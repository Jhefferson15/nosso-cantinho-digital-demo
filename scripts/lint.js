import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const IGNORED_DIRS = new Set(['node_modules', '.git', '.github', 'dist', 'coverage', 'tmp']);
const JSON_IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', 'tmp']);

function collectFiles(dir, files = [], ignoredDirs = IGNORED_DIRS) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (ignoredDirs.has(entry.name)) continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectFiles(fullPath, files, ignoredDirs);
        } else {
            files.push(fullPath);
        }
    }
    return files;
}

const allFiles = collectFiles(ROOT_DIR).sort();
const jsFiles = allFiles.filter((file) => file.endsWith('.js') || file.endsWith('.mjs'));
const jsonFiles = collectFiles(ROOT_DIR, [], JSON_IGNORED_DIRS)
    .filter((file) => file.endsWith('.json'))
    .sort();

let failures = 0;

for (const filePath of jsFiles) {
    const relPath = path.relative(ROOT_DIR, filePath);
    try {
        execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });
    } catch (error) {
        failures += 1;
        console.error(`[ERRO] Sintaxe invalida em ${relPath}:`);
        console.error(error.stderr?.toString() || error.message);
    }
}

for (const filePath of jsonFiles) {
    const relPath = path.relative(ROOT_DIR, filePath);
    try {
        JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
        failures += 1;
        console.error(`[ERRO] JSON invalido em ${relPath}: ${error.message}`);
    }
}

if (failures > 0) {
    console.error(`Lint falhou com ${failures} erro(s).`);
    process.exit(1);
}

console.log(`Lint OK: ${jsFiles.length} arquivos JS e ${jsonFiles.length} arquivos JSON verificados.`);
