import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createStaticServer } from '../scripts/serve.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function requestRaw(port, rawPath, { method = 'GET', headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        const req = http.request(
            {
                host: '127.0.0.1',
                port,
                path: rawPath,
                method,
                headers
            },
            (res) => {
                const chunks = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('end', () => {
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks)
                    });
                });
            }
        );
        req.on('error', reject);
        req.end();
    });
}

describe('servidor estatico e rotas principais', () => {
    let server;
    let baseUrl;
    let port;

    before(async () => {
        server = createStaticServer(ROOT_DIR);
        await new Promise((resolve) => {
            server.listen(0, '127.0.0.1', () => {
                const address = server.address();
                port = address.port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });
    });

    after(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    it('serve index.html, manifest.json, sw.js e bundles CSS/JS principais com HTTP 200', async () => {
        const expected = [
            { url: '/', contentType: 'text/html' },
            { url: '/index.html', contentType: 'text/html' },
            { url: '/manifest.json', contentType: 'application/json' },
            { url: '/sw.js', contentType: 'application/javascript' },
            { url: '/src/js/app.js', contentType: 'application/javascript' },
            { url: '/src/css/main.css', contentType: 'text/css' }
        ];

        for (const item of expected) {
            const res = await fetch(`${baseUrl}${item.url}`);
            assert.equal(res.status, 200, `Esperado HTTP 200 para ${item.url}`);
            const ctype = res.headers.get('content-type') || '';
            assert.ok(ctype.includes(item.contentType), `Content-Type inesperado para ${item.url}: ${ctype}`);
            assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
            assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
            assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');

            if (item.contentType === 'text/html') {
                const csp = res.headers.get('content-security-policy') || '';
                assert.ok(csp.includes("default-src 'self'"));
                assert.ok(csp.includes("frame-ancestors 'none'"));
                assert.equal(csp.includes("'unsafe-inline'"), false);
                assert.equal(csp.includes("'unsafe-eval'"), false);
                assert.equal(res.headers.get('x-frame-options'), 'DENY');
                assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
            }
        }

        const manifestRes = await fetch(`${baseUrl}/manifest.json`);
        const manifestJson = await manifestRes.json();
        assert.equal(manifestJson.start_url, './');
        assert.equal(manifestJson.scope, './');
    });

    it('serve todos os arquivos listados no precache do sw.js com HTTP 200', async () => {
        const swContent = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');
        const listMatch = swContent.match(/const urlsToCache = \[([\s\S]*?)\];/);
        assert.ok(listMatch);

        const entries = [...listMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
        assert.ok(entries.length > 0);

        for (const entry of entries) {
            const urlPath = entry === './' ? '/' : `/${entry.replace(/^\.\//, '')}`;
            const res = await fetch(`${baseUrl}${urlPath}`);
            assert.equal(res.status, 200, `Falha HTTP 200 no recurso precacheado ${entry}`);
            if (entry.endsWith('.webp')) {
                assert.equal(res.headers.get('content-type'), 'image/webp');
            }
        }
    });

    it('entrega templates HTML das rotas principais com atributos ARIA e sem dialogs nativos', async () => {
        const indexRes = await fetch(`${baseUrl}/index.html`);
        const indexHtml = await indexRes.text();
        assert.ok(indexHtml.includes('class="skip-link"'));
        assert.ok(indexHtml.includes('aria-label="Navegação principal"'));
        assert.ok(indexHtml.includes('aria-current="page"'));

        const momentsRes = await fetch(`${baseUrl}/src/pages/momentos.html`);
        const momentsHtml = await momentsRes.text();
        assert.ok(momentsHtml.includes('id="gallery-view"'));
        assert.ok(momentsHtml.includes('role="dialog"'));
        assert.ok(momentsHtml.includes('aria-modal="true"'));

        const galeriaRes = await fetch(`${baseUrl}/src/pages/galeria.html`);
        const galeriaHtml = await galeriaRes.text();
        assert.ok(indexHtml.includes('id="media-viewer"'));
        assert.ok(indexHtml.includes('role="dialog"'));
        assert.ok(galeriaHtml.includes('class="gallery-item-btn"'));
        assert.ok(galeriaHtml.includes('alt="Fotografia editorial'));

        const plansRes = await fetch(`${baseUrl}/src/pages/plans.html`);
        const plansHtml = await plansRes.text();
        assert.ok(plansHtml.includes('role="progressbar"'));
        assert.ok(plansHtml.includes('aria-haspopup="menu"'));
        assert.ok(plansHtml.includes('role="dialog"'));

        const journalRes = await fetch(`${baseUrl}/src/pages/journal.html`);
        const journalHtml = await journalRes.text();
        assert.ok(journalHtml.includes('role="tablist"'));
        assert.ok(journalHtml.includes('role="tabpanel"'));

        const audiosRes = await fetch(`${baseUrl}/src/pages/audios.html`);
        const audiosHtml = await audiosRes.text();
        assert.ok(audiosHtml.includes('type="range"') || audiosHtml.includes('role="slider"'));
    });

    it('bloqueia path traversal, encoding invalido e retorna 404 para rotas inexistentes no servidor estatico', async () => {
        const traversalRes = await requestRaw(port, '/..%2f..%2fpackage.json');
        assert.equal(traversalRes.status, 403);
        assert.ok(Number(traversalRes.headers['content-length']) > 0);

        const hiddenPaths = [
            '/.git/config',
            '/.github/CODEOWNERS',
            '/.gitignore',
            '/%2egit/config',
            '/.env',
            '/src/.hidden'
        ];
        for (const hiddenPath of hiddenPaths) {
            const hiddenRes = await requestRaw(port, hiddenPath);
            assert.equal(hiddenRes.status, 403, `Esperado HTTP 403 para segmento oculto ${hiddenPath}`);
        }

        // Verifica bloqueio de symlink escapando da raiz via realpathSync
        const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'ncd-serve-realpath-'));
        const tmpRoot = path.join(tmpBase, 'public');
        const outsideFile = path.join(tmpBase, 'segredo-externo.txt');
        fs.mkdirSync(tmpRoot, { recursive: true });
        fs.writeFileSync(path.join(tmpRoot, 'index.html'), '<h1>OK</h1>');
        fs.writeFileSync(outsideFile, 'fora da raiz');
        fs.symlinkSync(outsideFile, path.join(tmpRoot, 'escape.txt'));

        const symlinkServer = createStaticServer(tmpRoot);
        await new Promise((resolve) => symlinkServer.listen(0, '127.0.0.1', resolve));
        try {
            const symPort = symlinkServer.address().port;
            const okRes = await requestRaw(symPort, '/index.html');
            assert.equal(okRes.status, 200);
            const escapedRes = await requestRaw(symPort, '/escape.txt');
            assert.equal(escapedRes.status, 403);
        } finally {
            await new Promise((resolve) => symlinkServer.close(resolve));
            fs.rmSync(tmpBase, { recursive: true, force: true });
        }

        const badEncodingRes = await requestRaw(port, '/%E0%A4%A');
        assert.equal(badEncodingRes.status, 400);
        assert.ok(Number(badEncodingRes.headers['content-length']) > 0);

        const notFoundRes = await fetch(`${baseUrl}/rota-inexistente.html`);
        assert.equal(notFoundRes.status, 404);
        assert.ok(Number(notFoundRes.headers.get('content-length')) > 0);
    });

    it('envia Content-Length e Accept-Ranges e suporta Range (206 e 416) preservando protecoes', async () => {
        const audioDiskPath = path.join(ROOT_DIR, 'assets/audio/acorde-manha.wav');
        const audioBytes = fs.readFileSync(audioDiskPath);
        const audioSize = audioBytes.length;

        const fullAudioRes = await requestRaw(port, '/assets/audio/acorde-manha.wav');
        assert.equal(fullAudioRes.status, 200);
        assert.equal(fullAudioRes.headers['content-type'], 'audio/wav');
        assert.equal(fullAudioRes.headers['accept-ranges'], 'bytes');
        assert.equal(fullAudioRes.headers['content-length'], String(audioSize));
        assert.equal(fullAudioRes.headers['x-content-type-options'], 'nosniff');
        assert.equal(fullAudioRes.headers['referrer-policy'], 'no-referrer');
        assert.equal(fullAudioRes.headers['cross-origin-resource-policy'], 'same-origin');
        assert.deepEqual(fullAudioRes.body, audioBytes);

        const headAudioRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', { method: 'HEAD' });
        assert.equal(headAudioRes.status, 200);
        assert.equal(headAudioRes.headers['accept-ranges'], 'bytes');
        assert.equal(headAudioRes.headers['content-length'], String(audioSize));
        assert.equal(headAudioRes.body.length, 0);

        const openRangeRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', {
            headers: { Range: 'bytes=0-' }
        });
        assert.equal(openRangeRes.status, 206);
        assert.equal(openRangeRes.headers['accept-ranges'], 'bytes');
        assert.equal(openRangeRes.headers['content-range'], `bytes 0-${audioSize - 1}/${audioSize}`);
        assert.equal(openRangeRes.headers['content-length'], String(audioSize));
        assert.deepEqual(openRangeRes.body, audioBytes);

        const middleRangeRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', {
            headers: { Range: 'bytes=100-999' }
        });
        assert.equal(middleRangeRes.status, 206);
        assert.equal(middleRangeRes.headers['content-range'], `bytes 100-999/${audioSize}`);
        assert.equal(middleRangeRes.headers['content-length'], '900');
        assert.deepEqual(middleRangeRes.body, audioBytes.subarray(100, 1000));

        const clampedEndRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', {
            headers: { Range: `bytes=${audioSize - 64}-999999` }
        });
        assert.equal(clampedEndRes.status, 206);
        assert.equal(clampedEndRes.headers['content-range'], `bytes ${audioSize - 64}-${audioSize - 1}/${audioSize}`);
        assert.equal(clampedEndRes.headers['content-length'], '64');
        assert.deepEqual(clampedEndRes.body, audioBytes.subarray(audioSize - 64));

        const suffixRangeRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', {
            headers: { Range: 'bytes=-128' }
        });
        assert.equal(suffixRangeRes.status, 206);
        assert.equal(suffixRangeRes.headers['content-range'], `bytes ${audioSize - 128}-${audioSize - 1}/${audioSize}`);
        assert.equal(suffixRangeRes.headers['content-length'], '128');
        assert.deepEqual(suffixRangeRes.body, audioBytes.subarray(audioSize - 128));

        const htmlBytes = fs.readFileSync(path.join(ROOT_DIR, 'index.html'));
        const htmlRangeRes = await requestRaw(port, '/index.html', {
            headers: { Range: 'bytes=0-14' }
        });
        assert.equal(htmlRangeRes.status, 206);
        assert.equal(htmlRangeRes.headers['content-range'], `bytes 0-14/${htmlBytes.length}`);
        assert.equal(htmlRangeRes.headers['content-length'], '15');
        assert.ok((htmlRangeRes.headers['content-security-policy'] || '').includes("default-src 'self'"));
        assert.equal(htmlRangeRes.headers['x-frame-options'], 'DENY');
        assert.deepEqual(htmlRangeRes.body, htmlBytes.subarray(0, 15));

        const multiRangeRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', {
            headers: { Range: 'bytes=0-15, 32-47' }
        });
        assert.equal(multiRangeRes.status, 200);
        assert.equal(multiRangeRes.headers['content-length'], String(audioSize));
        assert.deepEqual(multiRangeRes.body, audioBytes);

        const invalidRanges = [
            `bytes=${audioSize}-`,
            'bytes=500-100',
            'bytes=-0',
            'bytes=-',
            'bytes=abc-def',
            'items=0-10'
        ];
        for (const badRange of invalidRanges) {
            const invalidRes = await requestRaw(port, '/assets/audio/acorde-manha.wav', {
                headers: { Range: badRange }
            });
            assert.equal(invalidRes.status, 416, `Esperado HTTP 416 para Range: ${badRange}`);
            assert.equal(invalidRes.headers['accept-ranges'], 'bytes');
            assert.equal(invalidRes.headers['content-range'], `bytes */${audioSize}`);
            assert.ok(Number(invalidRes.headers['content-length']) > 0);
        }
    });
});
