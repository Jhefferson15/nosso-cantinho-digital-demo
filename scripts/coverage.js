import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const COVERAGE_DIR = path.join(ROOT_DIR, 'coverage');
const LCOV_PATH = path.join(COVERAGE_DIR, 'lcov.info');

export const COVERAGE_THRESHOLDS = Object.freeze({
    criticalCore: Object.freeze({
        label: 'Nucleo Critico (core, repositories, services, moments-service, route-utils)',
        lines: 95,
        branches: 88,
        functions: 95
    }),
    exercisedGlobal: Object.freeze({
        label: 'Escopo Global Exercitado (src/js/**)',
        lines: 82,
        branches: 80,
        functions: 80
    })
});

function collectFiles(dir, ext = '.js', out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectFiles(full, ext, out);
        } else if (entry.name.endsWith(ext)) {
            out.push(full);
        }
    }
    return out;
}

function toPosixRelative(filePath) {
    const abs = path.isAbsolute(filePath) ? filePath : path.resolve(ROOT_DIR, filePath);
    return path.relative(ROOT_DIR, abs).split(path.sep).join('/');
}

function getExpectedCriticalFiles() {
    const coreFiles = collectFiles(path.join(ROOT_DIR, 'src/js/core'));
    const repoFiles = collectFiles(path.join(ROOT_DIR, 'src/js/repositories'));
    const serviceFiles = collectFiles(path.join(ROOT_DIR, 'src/js/services'));
    const extraFiles = [
        path.join(ROOT_DIR, 'src/js/moments/moments-service.js'),
        path.join(ROOT_DIR, 'src/js/router/route-utils.js')
    ].filter((filePath) => fs.existsSync(filePath));

    return [...coreFiles, ...repoFiles, ...serviceFiles, ...extraFiles]
        .map(toPosixRelative)
        .sort();
}

export function parseLcovReport(lcovText) {
    const records = new Map();
    let current = null;

    for (const rawLine of String(lcovText || '').split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;

        if (line.startsWith('SF:')) {
            const rel = toPosixRelative(line.slice(3));
            current = {
                path: rel,
                linesFound: 0,
                linesHit: 0,
                branchesFound: 0,
                branchesHit: 0,
                functionsFound: 0,
                functionsHit: 0
            };
        } else if (!current) {
            continue;
        } else if (line.startsWith('LF:')) {
            current.linesFound = Number(line.slice(3)) || 0;
        } else if (line.startsWith('LH:')) {
            current.linesHit = Number(line.slice(3)) || 0;
        } else if (line.startsWith('BRF:')) {
            current.branchesFound = Number(line.slice(4)) || 0;
        } else if (line.startsWith('BRH:')) {
            current.branchesHit = Number(line.slice(4)) || 0;
        } else if (line.startsWith('FNF:')) {
            current.functionsFound = Number(line.slice(4)) || 0;
        } else if (line.startsWith('FNH:')) {
            current.functionsHit = Number(line.slice(4)) || 0;
        } else if (line === 'end_of_record') {
            if (current.path.startsWith('src/js/')) {
                records.set(current.path, current);
            }
            current = null;
        }
    }

    return records;
}

export function computeMetrics(entries) {
    let linesFound = 0;
    let linesHit = 0;
    let branchesFound = 0;
    let branchesHit = 0;
    let functionsFound = 0;
    let functionsHit = 0;

    for (const item of entries) {
        linesFound += item.linesFound;
        linesHit += item.linesHit;
        branchesFound += item.branchesFound;
        branchesHit += item.branchesHit;
        functionsFound += item.functionsFound;
        functionsHit += item.functionsHit;
    }

    const pct = (hit, found) => (found === 0 ? 100 : Math.round((hit / found) * 10000) / 100);
    return {
        files: entries.length,
        linesFound,
        linesHit,
        branchesFound,
        branchesHit,
        functionsFound,
        functionsHit,
        linePct: pct(linesHit, linesFound),
        branchPct: pct(branchesHit, branchesFound),
        functionPct: pct(functionsHit, functionsFound)
    };
}

export function evaluateCoverageGates(recordsMap, expectedCriticalFiles) {
    const allEntries = [...recordsMap.values()];
    const criticalSet = new Set(expectedCriticalFiles);
    const missingCritical = expectedCriticalFiles.filter((filePath) => !recordsMap.has(filePath));
    const criticalEntries = allEntries.filter((entry) => criticalSet.has(entry.path));

    const criticalMetrics = computeMetrics(criticalEntries);
    const globalMetrics = computeMetrics(allEntries);

    const failures = [];
    if (missingCritical.length > 0) {
        failures.push(`Arquivos criticos ausentes da cobertura: ${missingCritical.join(', ')}`);
    }

    const checks = [
        { metrics: criticalMetrics, target: COVERAGE_THRESHOLDS.criticalCore },
        { metrics: globalMetrics, target: COVERAGE_THRESHOLDS.exercisedGlobal }
    ];

    for (const { metrics, target } of checks) {
        if (metrics.linePct < target.lines) {
            failures.push(`${target.label}: linhas ${metrics.linePct}% < meta ${target.lines}%`);
        }
        if (metrics.branchPct < target.branches) {
            failures.push(`${target.label}: branches ${metrics.branchPct}% < meta ${target.branches}%`);
        }
        if (metrics.functionPct < target.functions) {
            failures.push(`${target.label}: funcoes ${metrics.functionPct}% < meta ${target.functions}%`);
        }
    }

    return {
        ok: failures.length === 0,
        missingCritical,
        criticalMetrics,
        globalMetrics,
        failures
    };
}

function supportsIncludeFlag() {
    try {
        const help = execFileSync(process.execPath, ['--help'], { encoding: 'utf8' });
        return help.includes('--test-coverage-include');
    } catch {
        return false;
    }
}

function main() {
    fs.mkdirSync(COVERAGE_DIR, { recursive: true });
    const testFiles = collectFiles(path.join(ROOT_DIR, 'tests'), '.test.js')
        .map(toPosixRelative)
        .sort();

    if (testFiles.length === 0) {
        console.error('[ERRO] Nenhum arquivo de teste encontrado em tests/.');
        process.exit(1);
    }

    const nodeArgs = [
        '--test',
        '--experimental-test-coverage',
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        '--test-reporter=lcov',
        `--test-reporter-destination=${toPosixRelative(LCOV_PATH)}`
    ];

    if (supportsIncludeFlag()) {
        nodeArgs.push('--test-coverage-include=src/js/**');
    }

    nodeArgs.push(...testFiles);

    const runResult = spawnSync(process.execPath, nodeArgs, {
        cwd: ROOT_DIR,
        stdio: 'inherit'
    });

    if (runResult.status !== 0) {
        process.exit(runResult.status || 1);
    }

    if (!fs.existsSync(LCOV_PATH)) {
        console.error('[ERRO] Relatorio LCOV nativo nao foi gerado.');
        process.exit(1);
    }

    const records = parseLcovReport(fs.readFileSync(LCOV_PATH, 'utf8'));
    const expectedCritical = getExpectedCriticalFiles();
    const evaluation = evaluateCoverageGates(records, expectedCritical);

    console.log('');
    console.log('Resumo de Metas de Cobertura (Node nativo)');
    console.log('------------------------------------------------------------------------------');
    console.log(
        `Nucleo Critico (${evaluation.criticalMetrics.files}/${expectedCritical.length} arquivos): ` +
        `linhas ${evaluation.criticalMetrics.linePct}% (meta >= ${COVERAGE_THRESHOLDS.criticalCore.lines}%) | ` +
        `branches ${evaluation.criticalMetrics.branchPct}% (meta >= ${COVERAGE_THRESHOLDS.criticalCore.branches}%) | ` +
        `funcoes ${evaluation.criticalMetrics.functionPct}% (meta >= ${COVERAGE_THRESHOLDS.criticalCore.functions}%)`
    );
    console.log(
        `Escopo Global Exercitado (${evaluation.globalMetrics.files} arquivos): ` +
        `linhas ${evaluation.globalMetrics.linePct}% (meta >= ${COVERAGE_THRESHOLDS.exercisedGlobal.lines}%) | ` +
        `branches ${evaluation.globalMetrics.branchPct}% (meta >= ${COVERAGE_THRESHOLDS.exercisedGlobal.branches}%) | ` +
        `funcoes ${evaluation.globalMetrics.functionPct}% (meta >= ${COVERAGE_THRESHOLDS.exercisedGlobal.functions}%)`
    );
    console.log(`Relatorio LCOV salvo em: ${toPosixRelative(LCOV_PATH)}`);
    console.log('------------------------------------------------------------------------------');

    if (!evaluation.ok) {
        for (const msg of evaluation.failures) {
            console.error(`[FALHA META] ${msg}`);
        }
        process.exit(1);
    }

    console.log('Cobertura OK: todas as metas minimas foram atendidas.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
    main();
}
