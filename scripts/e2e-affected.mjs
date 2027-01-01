#!/usr/bin/env node
/**
 * Select Playwright E2E tags from the files a change touches.
 * Prints FULL, @smoke, or a --grep pattern of affected tags plus @smoke.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_MAP = path.join(ROOT, 'e2e/affected-map.json');
const SMOKE = '@smoke';

export function normalizePath(file) {
    return String(file || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

export function globToRegExp(glob) {
    const source = normalizePath(glob);
    let pattern = '';
    for (let i = 0; i < source.length; i += 1) {
        const char = source[i];
        if (char === '*' && source[i + 1] === '*') {
            if (source[i + 2] === '/') {
                pattern += '(?:.*/)?';
                i += 2;
            } else {
                pattern += '.*';
                i += 1;
            }
        } else if (char === '*') {
            pattern += '[^/]*';
        } else if (char === '?') {
            pattern += '[^/]';
        } else if ('+.^${}()|[]\\'.includes(char)) {
            pattern += `\\${char}`;
        } else {
            pattern += char;
        }
    }
    return new RegExp(`^${pattern}$`);
}

export function matchesGlob(file, glob) {
    return globToRegExp(glob).test(normalizePath(file));
}

export function loadAffectedMap(mapPath = DEFAULT_MAP) {
    return JSON.parse(fs.readFileSync(mapPath, 'utf8'));
}

function uniqueSortedTags(tags) {
    const rest = [...new Set(tags.filter((tag) => tag && tag !== SMOKE))].sort();
    return [SMOKE, ...rest];
}

export function grepPattern(tags) {
    return uniqueSortedTags(tags).join('|');
}

export function selectE2e(files, map = loadAffectedMap()) {
    const changed = [...new Set((files || []).map(normalizePath).filter(Boolean))];
    if (changed.length === 0) {
        return { mode: 'smoke', grep: SMOKE, tags: [SMOKE], files: changed };
    }

    const tags = new Set();
    for (const file of changed) {
        if ((map.full || []).some((glob) => matchesGlob(file, glob))) {
            return { mode: 'full', grep: 'FULL', tags: [], files: changed, reason: file };
        }

        const matched = (map.paths || []).filter((entry) => matchesGlob(file, entry.glob));
        if (matched.length > 0) {
            for (const entry of matched) {
                for (const tag of entry.tags || []) tags.add(tag);
            }
            continue;
        }

        if (file === 'src' || file.startsWith('src/')
            || file === 'e2e' || file.startsWith('e2e/')
            || file.startsWith('scripts/e2e')) {
            return { mode: 'full', grep: 'FULL', tags: [], files: changed, reason: file };
        }
    }

    const selected = uniqueSortedTags([...tags]);
    return {
        mode: selected.length === 1 ? 'smoke' : 'affected',
        grep: grepPattern(selected),
        tags: selected,
        files: changed,
    };
}

function gitLines(args, cwd = ROOT) {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    if (result.status !== 0) {
        const detail = (result.stderr || result.stdout || '').trim();
        throw new Error(`git ${args.join(' ')} failed${detail ? `: ${detail}` : ''}`);
    }
    return (result.stdout || '').split('\n').map((line) => line.trim()).filter(Boolean);
}

export function listChangedFiles({ base = process.env.E2E_AFFECTED_BASE || 'origin/dev', files, cwd = ROOT } = {}) {
    if (files?.length) return files.map(normalizePath);
    // --no-renames keeps both sides of a move so a FULL trigger cannot hide behind a narrower destination.
    const committed = gitLines(['diff', '--name-only', '--no-renames', `${base}...HEAD`], cwd);
    const unstaged = gitLines(['diff', '--name-only', '--no-renames'], cwd);
    const staged = gitLines(['diff', '--name-only', '--no-renames', '--cached'], cwd);
    const untracked = gitLines(['ls-files', '--others', '--exclude-standard'], cwd);
    return [...new Set([...committed, ...unstaged, ...staged, ...untracked].map(normalizePath))];
}

function parseArgs(argv) {
    const options = { run: false, base: process.env.E2E_AFFECTED_BASE || 'origin/dev', files: [] };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--run') options.run = true;
        else if (arg === '--base') options.base = argv[++i];
        else if (arg === '--files') {
            options.files = argv.slice(i + 1).filter((value) => !value.startsWith('--'));
            break;
        } else if (arg === '--help' || arg === '-h') options.help = true;
        else throw new Error(`Unknown argument: ${arg}`);
    }
    return options;
}

function printHelp() {
    process.stdout.write(`Usage: node scripts/e2e-affected.mjs [--base <ref>] [--files <paths...>] [--run]

Print FULL, @smoke, or a Playwright --grep pattern for the current change.
--run executes the matching Playwright suite.
`);
}

function runPlaywright(selection) {
    const args = ['playwright', 'test', '-c', 'e2e/playwright.config.js'];
    if (selection.mode !== 'full') args.push('--grep', selection.grep);
    const result = spawnSync('npx', args, { cwd: ROOT, stdio: 'inherit' });
    process.exit(result.status ?? 1);
}

function main(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);
    if (options.help) {
        printHelp();
        return;
    }
    const files = listChangedFiles(options);
    const selection = selectE2e(files);
    process.stderr.write(`e2e-affected: ${files.length} file(s) -> ${selection.grep}\n`);
    if (options.run) {
        runPlaywright(selection);
        return;
    }
    process.stdout.write(`${selection.grep}\n`);
}

const invokedDirectly = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
    try {
        main();
    } catch (error) {
        process.stderr.write(`${error.message}\n`);
        process.exit(1);
    }
}
