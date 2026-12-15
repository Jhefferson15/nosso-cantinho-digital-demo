import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

export const ALLOWED_EXTERNAL_URLS = Object.freeze([]);
const ALLOWED_XML_NAMESPACES = new Set(['http://www.w3.org/2000/svg']);

const ALLOWED_EXTERNAL_SET = new Set(ALLOWED_EXTERNAL_URLS);
const URL_PATTERN = /https?:\/\/[^\s"'`)<>]+/g;
const ACTION_USES_PATTERN = /^\s*(?:-\s*)?uses:\s*([^\s#]+)/;
const PINNED_ACTION_REF_PATTERN = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._/-]+@(?:v\d+(?:\.\d+)*|[0-9a-f]{40})$/;

function collectFiles(dir, extensions, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectFiles(fullPath, extensions, out);
        } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
            out.push(fullPath);
        }
    }
    return out;
}

function stripYamlComments(content) {
    return content
        .split(/\r?\n/)
        .filter((line) => !/^\s*#/.test(line))
        .join('\n');
}

export function validatePackagePolicy(rootDir = ROOT_DIR) {
    const errors = [];
    const pkgPath = path.join(rootDir, 'package.json');
    if (!fs.existsSync(pkgPath)) {
        return ['package.json nao encontrado.'];
    }

    let pkg;
    try {
        pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch (error) {
        return [`package.json invalido: ${error.message}`];
    }

    if (pkg.private !== true) {
        errors.push('package.json deve manter "private": true para evitar publicacao acidental.');
    }
    if (!pkg.license || typeof pkg.license !== 'string') {
        errors.push('package.json deve declarar "license".');
    }
    if (!pkg.engines || typeof pkg.engines.node !== 'string') {
        errors.push('package.json deve declarar "engines.node".');
    }

    const runtimeDeps = Object.keys(pkg.dependencies || {});
    const devDeps = Object.keys(pkg.devDependencies || {});
    if (runtimeDeps.length > 0 || devDeps.length > 0) {
        errors.push(
            `Dependencias npm nao esperadas neste projeto sem frameworks: runtime=[${runtimeDeps.join(', ')}], dev=[${devDeps.join(', ')}].`
        );
    }

    if (fs.existsSync(path.join(rootDir, 'node_modules'))) {
        errors.push('Diretorio node_modules detectado; este projeto opera sem dependencias instaladas.');
    }

    return errors;
}

export function validateExternalCdnAllowlist(rootDir = ROOT_DIR) {
    const errors = [];
    const runtimeFiles = [
        path.join(rootDir, 'index.html'),
        path.join(rootDir, 'offline.html'),
        path.join(rootDir, 'manifest.json'),
        path.join(rootDir, 'sw.js'),
        ...collectFiles(path.join(rootDir, 'src'), ['.js', '.html', '.css'])
    ].filter((filePath) => fs.existsSync(filePath));

    for (const filePath of runtimeFiles) {
        const relPath = path.relative(rootDir, filePath).split(path.sep).join('/');
        const content = fs.readFileSync(filePath, 'utf8');
        const matches = content.match(URL_PATTERN) || [];

        for (const rawUrl of matches) {
            const cleanUrl = rawUrl.replace(/[;,]+$/, '');
            if (ALLOWED_XML_NAMESPACES.has(cleanUrl)) {
                continue;
            }
            if (cleanUrl.startsWith('http://')) {
                errors.push(`URL HTTP insegura detectada em ${relPath}: ${cleanUrl}`);
                continue;
            }
            if (!ALLOWED_EXTERNAL_SET.has(cleanUrl)) {
                errors.push(`URL externa nao listada na allowlist em ${relPath}: ${cleanUrl}`);
            }
        }
    }

    const indexPath = path.join(rootDir, 'index.html');
    if (fs.existsSync(indexPath)) {
        const indexHtml = fs.readFileSync(indexPath, 'utf8');
        const externalStyleLinks = indexHtml.match(/<link\b[^>]*rel=["']stylesheet["'][^>]*https:\/\/[^>]*>/gi) || [];
        for (const linkTag of externalStyleLinks) {
            if (!/\bcrossorigin=["']anonymous["']/i.test(linkTag)) {
                errors.push(`Stylesheet externa sem crossorigin="anonymous" em index.html: ${linkTag}`);
            }
            if (!/\breferrerpolicy=["']no-referrer["']/i.test(linkTag)) {
                errors.push(`Stylesheet externa sem referrerpolicy="no-referrer" em index.html: ${linkTag}`);
            }
        }
    }

    return errors;
}

export function validateWorkflowSupplyChain(rootDir = ROOT_DIR) {
    const errors = [];
    const workflowsDir = path.join(rootDir, '.github', 'workflows');
    if (!fs.existsSync(workflowsDir)) {
        return ['Diretorio .github/workflows nao encontrado.'];
    }

    const workflowFiles = collectFiles(workflowsDir, ['.yml', '.yaml']).sort();
    if (workflowFiles.length === 0) {
        return ['Nenhum workflow encontrado em .github/workflows.'];
    }

    for (const filePath of workflowFiles) {
        const relPath = path.relative(rootDir, filePath).split(path.sep).join('/');
        const raw = fs.readFileSync(filePath, 'utf8');
        const effective = stripYamlComments(raw);

        if (!/^\s*permissions:/m.test(effective)) {
            errors.push(`Workflow sem declaracao explicita de permissions: ${relPath}`);
        }

        for (const line of effective.split(/\r?\n/)) {
            const match = line.match(ACTION_USES_PATTERN);
            if (!match) continue;
            const actionRef = match[1].replace(/^['"]|['"]$/g, '');
            if (actionRef.startsWith('./')) continue;
            if (!PINNED_ACTION_REF_PATTERN.test(actionRef)) {
                errors.push(`Action sem versao ou SHA fixado em ${relPath}: ${actionRef}`);
            }
        }
    }

    const releasePath = path.join(workflowsDir, 'release.yml');
    if (fs.existsSync(releasePath)) {
        const releaseEffective = stripYamlComments(fs.readFileSync(releasePath, 'utf8'));
        if (!/^\s*workflow_dispatch:/m.test(releaseEffective)) {
            errors.push('release.yml deve declarar gatilho manual workflow_dispatch.');
        }
        if (/^\s*(push|pull_request|release|schedule):/m.test(releaseEffective)) {
            errors.push('release.yml nao pode conter gatilhos automaticos (push, pull_request, release, schedule).');
        }
        if (/contents:\s*write|pages:\s*write|id-token:\s*write/.test(releaseEffective)) {
            errors.push('release.yml nao deve solicitar permissoes de escrita/publicacao automatica.');
        }
        if (/\bnpm\s+publish\b|\bgh\s+release\s+create\b/.test(releaseEffective)) {
            errors.push('release.yml nao deve executar publicacao automatica (npm publish / gh release create).');
        }
    }

    return errors;
}

export function runDependencyAudit(rootDir = ROOT_DIR) {
    const errors = [
        ...validatePackagePolicy(rootDir),
        ...validateExternalCdnAllowlist(rootDir),
        ...validateWorkflowSupplyChain(rootDir)
    ];

    return {
        ok: errors.length === 0,
        errors
    };
}

function main() {
    const result = runDependencyAudit(ROOT_DIR);
    if (!result.ok) {
        for (const error of result.errors) {
            console.error(`[ERRO AUDITORIA] ${error}`);
        }
        process.exit(1);
    }
    console.log('Auditoria de dependencias e cadeia de suprimentos OK: zero pacotes runtime, CDNs fixadas e workflows seguros.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main();
}
