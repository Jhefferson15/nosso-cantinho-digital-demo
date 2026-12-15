import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.wav': 'audio/wav',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.txt': 'text/plain; charset=utf-8',
    '.ico': 'image/x-icon'
};

export const STATIC_CSP_DIRECTIVES = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "media-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "child-src 'self'"
].join('; ');

const BASE_SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin'
};

function buildResponseHeaders(ext, contentType, extraHeaders = {}, relativePath = '') {
    const headers = {
        ...BASE_SECURITY_HEADERS,
        'Content-Type': contentType,
        ...extraHeaders
    };

    if (relativePath === 'sw.js') {
        headers['Cache-Control'] = 'no-cache';
    }

    if (ext === '.html') {
        headers['Content-Security-Policy'] = STATIC_CSP_DIRECTIVES;
        headers['X-Frame-Options'] = 'DENY';
        headers['Cross-Origin-Opener-Policy'] = 'same-origin';
        headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()';
    }

    return headers;
}

function sendTextResponse(res, statusCode, message, method = 'GET', extraHeaders = {}) {
    const body = Buffer.from(message, 'utf8');
    res.writeHead(statusCode, {
        ...BASE_SECURITY_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': String(body.length),
        ...extraHeaders
    });
    if (method === 'HEAD') {
        res.end();
        return;
    }
    res.end(body);
}

function parseSingleByteRange(spec, fileSize) {
    const match = /^(\d*)-(\d*)$/.exec(spec);
    if (!match) return null;

    const [, rawStart, rawEnd] = match;
    if (!rawStart && !rawEnd) return null;
    if (fileSize === 0) return null;

    if (!rawStart) {
        const suffixLength = Number(rawEnd);
        if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
            return null;
        }
        const boundedSuffix = Math.min(suffixLength, fileSize);
        return {
            start: fileSize - boundedSuffix,
            end: fileSize - 1
        };
    }

    const start = Number(rawStart);
    if (!Number.isSafeInteger(start) || start < 0 || start >= fileSize) {
        return null;
    }

    const parsedEnd = rawEnd ? Number(rawEnd) : fileSize - 1;
    if (Number.isNaN(parsedEnd) || parsedEnd < start) {
        return null;
    }

    return {
        start,
        end: Math.min(parsedEnd, fileSize - 1)
    };
}

function parseByteRange(rangeHeader, fileSize) {
    if (typeof rangeHeader !== 'string') {
        return { kind: 'none' };
    }

    const match = /^bytes=(.+)$/i.exec(rangeHeader.trim());
    if (!match) {
        return { kind: 'invalid' };
    }

    const rangeSet = match[1].trim();
    if (!rangeSet) {
        return { kind: 'invalid' };
    }

    if (rangeSet.includes(',')) {
        const specs = rangeSet.split(',').map((part) => part.trim());
        const allSyntaxValid = specs.every((spec) => /^(?:\d+-\d*|-\d+)$/.test(spec));
        if (!allSyntaxValid) {
            return { kind: 'invalid' };
        }
        const anySatisfiable = specs.some((spec) => parseSingleByteRange(spec, fileSize) !== null);
        return anySatisfiable ? { kind: 'ignore' } : { kind: 'invalid' };
    }

    const parsed = parseSingleByteRange(rangeSet, fileSize);
    if (!parsed) {
        return { kind: 'invalid' };
    }

    return { kind: 'range', start: parsed.start, end: parsed.end };
}

function streamFile(filePath, res, options, method) {
    const stream = fs.createReadStream(filePath, options);
    res.on('close', () => {
        if (!stream.destroyed) {
            stream.destroy();
        }
    });
    stream.on('error', () => {
        if (!res.headersSent) {
            sendTextResponse(res, 500, 'Internal Server Error', method);
        } else if (!res.destroyed) {
            res.destroy();
        }
    });
    stream.pipe(res);
}

function hasHiddenSegment(rawPath) {
    if (typeof rawPath !== 'string' || !rawPath) return false;
    return rawPath
        .split(/[/\\]+/)
        .filter(Boolean)
        .some((segment) => segment.startsWith('.'));
}

export function createStaticServer(rootDir = ROOT_DIR) {
    const resolvedRoot = path.resolve(rootDir);
    const realRoot = fs.realpathSync(resolvedRoot);

    return http.createServer((req, res) => {
        const method = (req.method || 'GET').toUpperCase();
        let requestUrl;
        try {
            requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        } catch {
            sendTextResponse(res, 400, 'Bad Request', method);
            return;
        }

        let decodedPath;
        try {
            decodedPath = decodeURIComponent(requestUrl.pathname);
        } catch {
            sendTextResponse(res, 400, 'Bad Request', method);
            return;
        }

        if (decodedPath.includes('\0')) {
            sendTextResponse(res, 400, 'Bad Request', method);
            return;
        }

        if (hasHiddenSegment(decodedPath)) {
            sendTextResponse(res, 403, 'Forbidden', method);
            return;
        }

        const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
        const candidatePath = path.resolve(realRoot, relativePath);

        if (candidatePath !== realRoot && !candidatePath.startsWith(realRoot + path.sep)) {
            sendTextResponse(res, 403, 'Forbidden', method);
            return;
        }

        if (hasHiddenSegment(path.relative(realRoot, candidatePath))) {
            sendTextResponse(res, 403, 'Forbidden', method);
            return;
        }

        let filePath;
        let stat;
        try {
            filePath = fs.realpathSync(candidatePath);
            if (filePath !== realRoot && !filePath.startsWith(realRoot + path.sep)) {
                sendTextResponse(res, 403, 'Forbidden', method);
                return;
            }
            if (hasHiddenSegment(path.relative(realRoot, filePath))) {
                sendTextResponse(res, 403, 'Forbidden', method);
                return;
            }
            stat = fs.statSync(filePath);
            if (stat.isDirectory()) {
                const indexCandidate = path.join(filePath, 'index.html');
                filePath = fs.realpathSync(indexCandidate);
                if (filePath !== realRoot && !filePath.startsWith(realRoot + path.sep)) {
                    sendTextResponse(res, 403, 'Forbidden', method);
                    return;
                }
                if (hasHiddenSegment(path.relative(realRoot, filePath))) {
                    sendTextResponse(res, 403, 'Forbidden', method);
                    return;
                }
                stat = fs.statSync(filePath);
            }
        } catch (error) {
            if (error?.code === 'EACCES') {
                sendTextResponse(res, 403, 'Forbidden', method);
                return;
            }
            stat = null;
        }

        if (!stat || !stat.isFile()) {
            sendTextResponse(res, 404, 'Not Found', method);
            return;
        }

        const fileSize = stat.size;
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const rangeResult = parseByteRange(req.headers.range, fileSize);

        if (rangeResult.kind === 'invalid') {
            sendTextResponse(res, 416, 'Range Not Satisfiable', method, {
                'Accept-Ranges': 'bytes',
                'Content-Range': `bytes */${fileSize}`
            });
            return;
        }

        if (rangeResult.kind === 'range') {
            const { start, end } = rangeResult;
            const chunkLength = end - start + 1;
            res.writeHead(
                206,
                buildResponseHeaders(
                    ext,
                    contentType,
                    {
                        'Accept-Ranges': 'bytes',
                        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                        'Content-Length': String(chunkLength)
                    },
                    relativePath
                )
            );
            if (method === 'HEAD') {
                res.end();
                return;
            }
            streamFile(filePath, res, { start, end }, method);
            return;
        }

        res.writeHead(
            200,
            buildResponseHeaders(
                ext,
                contentType,
                {
                    'Accept-Ranges': 'bytes',
                    'Content-Length': String(fileSize)
                },
                relativePath
            )
        );
        if (method === 'HEAD' || fileSize === 0) {
            res.end();
            return;
        }
        streamFile(filePath, res, undefined, method);
    });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const server = createStaticServer(ROOT_DIR);
    server.listen(PORT, HOST, () => {
        console.log(`Servidor local ativo em http://${HOST}:${PORT}`);
    });
}
