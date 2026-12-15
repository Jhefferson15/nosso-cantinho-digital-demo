import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    runDependencyAudit,
    validateExternalCdnAllowlist,
    validatePackagePolicy,
    validateWorkflowSupplyChain
} from '../scripts/audit-dependencies.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

const REQUIRED_FILES = [
    '.editorconfig',
    '.gitattributes',
    '.github/CODEOWNERS',
    '.github/LABELS.md',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/dependabot.yml',
    '.github/labels.json',
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/ISSUE_TEMPLATE/a11y_docs.yml',
    '.github/workflows/ci.yml',
    '.github/workflows/codeql.yml',
    '.github/workflows/dependency-review.yml',
    '.github/workflows/release.yml',
    'CODE_OF_CONDUCT.md',
    'CONTRIBUTING.md',
    'assets/ATTRIBUTION.md',
    'scripts/audit-dependencies.js'
];

function collectFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectFiles(fullPath, out);
        } else {
            out.push(fullPath);
        }
    }
    return out;
}

describe('integracoes perifericas de repositorio', () => {
    it('contem todos os arquivos de governanca, templates, workflows e configuracao esperados', () => {
        for (const relPath of REQUIRED_FILES) {
            const absPath = path.join(ROOT_DIR, relPath);
            assert.equal(fs.existsSync(absPath), true, `Arquivo obrigatorio ausente: ${relPath}`);
            const content = fs.readFileSync(absPath, 'utf8');
            assert.ok(content.trim().length > 0, `Arquivo vazio: ${relPath}`);
        }
    });

    it('mantem labels.json valido e consistente com LABELS.md, templates de issue e dependabot.yml', () => {
        const labels = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, '.github/labels.json'), 'utf8'));
        assert.ok(Array.isArray(labels) && labels.length >= 10);

        const labelNames = new Set();
        const labelsDoc = fs.readFileSync(path.join(ROOT_DIR, '.github/LABELS.md'), 'utf8');

        for (const label of labels) {
            assert.equal(typeof label.name, 'string');
            assert.ok(label.name.length > 0 && label.name.length <= 50, `Nome de label fora do limite: ${label.name}`);
            assert.equal(labelNames.has(label.name), false, `Label duplicada: ${label.name}`);
            labelNames.add(label.name);

            assert.match(label.color, /^[0-9a-fA-F]{6}$/, `Cor hexadecimal invalida em ${label.name}: ${label.color}`);
            assert.equal(typeof label.description, 'string');
            assert.ok(
                label.description.length > 0 && label.description.length <= 100,
                `Descricao fora do limite de 100 chars em ${label.name}`
            );

            assert.ok(
                labelsDoc.includes(`\`${label.name}\``),
                `Label ${label.name} ausente da documentacao em .github/LABELS.md`
            );
        }

        const templates = [
            '.github/ISSUE_TEMPLATE/bug_report.yml',
            '.github/ISSUE_TEMPLATE/feature_request.yml',
            '.github/ISSUE_TEMPLATE/a11y_docs.yml'
        ];
        for (const relTemplate of templates) {
            const raw = fs.readFileSync(path.join(ROOT_DIR, relTemplate), 'utf8');
            const labelsBlock = raw.match(/^labels:\r?\n((?:\s+-\s+.+\r?\n)+)/m);
            assert.ok(labelsBlock, `Bloco labels nao encontrado em ${relTemplate}`);
            const templateLabels = [...labelsBlock[1].matchAll(/^\s+-\s+([^\s#]+)/gm)].map((m) => m[1]);
            assert.ok(templateLabels.length > 0);
            for (const name of templateLabels) {
                assert.equal(labelNames.has(name), true, `Label "${name}" usada em ${relTemplate} nao existe em labels.json`);
            }
        }

        const dependabotRaw = fs.readFileSync(path.join(ROOT_DIR, '.github/dependabot.yml'), 'utf8');
        const dependabotLabels = [...dependabotRaw.matchAll(/^\s+-\s+"([^"]+)"/gm)].map((m) => m[1]);
        assert.ok(dependabotLabels.length >= 2);
        for (const name of dependabotLabels) {
            assert.equal(labelNames.has(name), true, `Label "${name}" usada em dependabot.yml nao existe em labels.json`);
        }
    });

    it('configura workflows completos com matriz Node, CodeQL, dependency review e release manual bloqueado', () => {
        const ciYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/ci.yml'), 'utf8');
        assert.ok(ciYml.includes('node-version: [ "20", "22", "24" ]'));
        assert.ok(ciYml.includes('npm run lint'));
        assert.ok(ciYml.includes('npm test'));
        assert.ok(ciYml.includes('npm run test:coverage'));
        assert.ok(ciYml.includes('npm run audit:deps'));

        const codeqlYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/codeql.yml'), 'utf8');
        assert.ok(codeqlYml.includes('javascript-typescript'));
        assert.ok(codeqlYml.includes('github/codeql-action/init@v3'));
        assert.ok(codeqlYml.includes('github/codeql-action/analyze@v3'));
        assert.ok(codeqlYml.includes('security-events: write'));

        const depReviewYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/dependency-review.yml'), 'utf8');
        assert.ok(depReviewYml.includes('actions/dependency-review-action@v4'));
        assert.ok(depReviewYml.includes('npm run audit:deps'));
        assert.ok(depReviewYml.includes('pull_request:'));
        assert.ok(depReviewYml.includes('pull-requests: write'));

        const releaseYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/release.yml'), 'utf8');
        assert.ok(releaseYml.includes('workflow_dispatch:'));
        assert.ok(releaseYml.includes('AUTO_PUBLISH_ENABLED: "false"'));
        assert.ok(releaseYml.includes('if: ${{ false }}'));
        assert.equal(releaseYml.includes('contents: write'), false);
        assert.equal(releaseYml.includes('pages: write'), false);
        assert.ok(releaseYml.includes('offline.html'));
        assert.ok(releaseYml.includes('CONFIRM_DRY_RUN: ${{ inputs.confirm_dry_run }}'));
        assert.equal(releaseYml.includes('"${{ inputs.confirm_dry_run }}"'), false);

        for (const wf of [ciYml, codeqlYml, depReviewYml, releaseYml]) {
            assert.ok(wf.includes('timeout-minutes:'), 'Todo workflow deve definir timeout-minutes nos jobs');
        }

        const codeowners = fs.readFileSync(path.join(ROOT_DIR, '.github/CODEOWNERS'), 'utf8');
        assert.ok(codeowners.includes('@Jhefferson15'));
        assert.equal(codeowners.includes('@mantenedor-demo'), false);

        const gitignore = fs.readFileSync(path.join(ROOT_DIR, '.gitignore'), 'utf8');
        for (const pattern of ['!.env.example', '*.pem', '*.key', '*.bak', '*.swp', '.npmrc', 'screenshots/', '.gemini/']) {
            assert.ok(gitignore.includes(pattern), `Padrao ausente no .gitignore: ${pattern}`);
        }

        const attribution = fs.readFileSync(path.join(ROOT_DIR, 'assets/ATTRIBUTION.md'), 'utf8');
        for (const item of [
            '2026-12-14',
            'galeria-1.webp',
            'momento-4.webp',
            'acorde-manha.wav',
            'brisa-tarde.wav',
            'fraunces-OFL.txt',
            'caveat-OFL.txt',
            'docs/showcase/assets/'
        ]) {
            assert.ok(attribution.includes(item), `Item ausente em assets/ATTRIBUTION.md: ${item}`);
        }
    });

    it('nao possui emojis, CRLF nem dados pessoais nos novos arquivos de configuracao e comunidade', () => {
        const filesToCheck = [
            path.join(ROOT_DIR, '.editorconfig'),
            path.join(ROOT_DIR, '.gitattributes'),
            path.join(ROOT_DIR, 'CONTRIBUTING.md'),
            path.join(ROOT_DIR, 'CODE_OF_CONDUCT.md'),
            path.join(ROOT_DIR, 'assets/ATTRIBUTION.md'),
            path.join(ROOT_DIR, 'scripts/audit-dependencies.js'),
            path.join(ROOT_DIR, 'tests/repo-integrations.test.js'),
            ...collectFiles(path.join(ROOT_DIR, '.github'))
        ];

        const piiPatterns = [
            /@gmail\.com\b/i,
            /@hotmail\.com\b/i,
            /@outlook\.com\b/i,
            /@yahoo\.com\b/i,
            /\/home\/[a-z0-9_-]+\//i,
            /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/
        ];

        for (const filePath of filesToCheck) {
            const rel = path.relative(ROOT_DIR, filePath);
            const rawBuffer = fs.readFileSync(filePath);
            const text = rawBuffer.toString('utf8');

            assert.equal(rawBuffer.includes('\r\n'), false, `Final de linha CRLF encontrado em ${rel}`);
            assert.equal(EMOJI_REGEX.test(text), false, `Emoji encontrado em ${rel}`);

            if (rel !== 'tests/repo-integrations.test.js') {
                for (const pattern of piiPatterns) {
                    assert.equal(pattern.test(text), false, `Padrao sensivel/PII (${pattern}) encontrado em ${rel}`);
                }
            }
        }
    });

    it('aprova a auditoria de dependencias do repositorio e detecta violacoes simuladas', () => {
        const result = runDependencyAudit(ROOT_DIR);
        assert.equal(result.ok, true, `Falhas na auditoria: ${result.errors.join('; ')}`);

        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ncd-audit-'));
        try {
            fs.mkdirSync(path.join(tmpDir, '.github/workflows'), { recursive: true });
            fs.writeFileSync(
                path.join(tmpDir, 'package.json'),
                JSON.stringify({ name: 'tmp', private: false, dependencies: { lodash: '4.17.21' } })
            );
            const pkgErrors = validatePackagePolicy(tmpDir);
            assert.ok(pkgErrors.some((msg) => msg.includes('"private": true')));
            assert.ok(pkgErrors.some((msg) => msg.includes('Dependencias npm nao esperadas')));

            fs.writeFileSync(path.join(tmpDir, 'index.html'), '<script src="https://evil.example/app.js"></script>');
            const cdnErrors = validateExternalCdnAllowlist(tmpDir);
            assert.ok(cdnErrors.some((msg) => msg.includes('https://evil.example/app.js')));

            fs.writeFileSync(
                path.join(tmpDir, '.github/workflows/release.yml'),
                'on:\n  push:\n    branches: [main]\njobs:\n  x:\n    steps:\n      - uses: actions/checkout@main\n'
            );
            const wfErrors = validateWorkflowSupplyChain(tmpDir);
            assert.ok(wfErrors.some((msg) => msg.includes('permissions')));
            assert.ok(wfErrors.some((msg) => msg.includes('actions/checkout@main')));
            assert.ok(wfErrors.some((msg) => msg.includes('gatilhos automaticos')));
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
