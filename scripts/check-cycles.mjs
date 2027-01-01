#!/usr/bin/env node
/**
 * Fail if src/otherland_client/src has a static ESM import cycle.
 * Dynamic import() is ignored. Bare package specifiers are ignored.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultRoot = path.join(repoRoot, 'src/otherland_client/src');
const root = path.resolve(process.argv[2] || defaultRoot);

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function listJsFiles(dir) {
    const files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...listJsFiles(full));
        else if (entry.isFile() && entry.name.endsWith('.js')) files.push(full);
    }
    return files;
}

function resolveImport(fromFile, specifier) {
    if (!specifier.startsWith('.')) return null;
    const base = path.resolve(path.dirname(fromFile), specifier);
    const candidates = [base, `${base}.js`, path.join(base, 'index.js')];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
    return null;
}

function importsOf(file) {
    const source = fs.readFileSync(file, 'utf8');
    const found = [];
    for (const match of source.matchAll(IMPORT_RE)) {
        const resolved = resolveImport(file, match[1]);
        if (resolved) found.push(resolved);
    }
    return found;
}

function stronglyConnected(graph) {
    let index = 0;
    const stack = [];
    const onStack = new Set();
    const indices = new Map();
    const lowlink = new Map();
    const components = [];

    function visit(node) {
        indices.set(node, index);
        lowlink.set(node, index);
        index += 1;
        stack.push(node);
        onStack.add(node);

        for (const next of graph.get(node) || []) {
            if (!indices.has(next)) {
                visit(next);
                lowlink.set(node, Math.min(lowlink.get(node), lowlink.get(next)));
            } else if (onStack.has(next)) {
                lowlink.set(node, Math.min(lowlink.get(node), indices.get(next)));
            }
        }

        if (lowlink.get(node) === indices.get(node)) {
            const component = [];
            let current;
            do {
                current = stack.pop();
                onStack.delete(current);
                component.push(current);
            } while (current !== node);
            components.push(component);
        }
    }

    for (const node of graph.keys()) {
        if (!indices.has(node)) visit(node);
    }
    return components;
}

if (!fs.existsSync(root)) {
    console.error(`check-cycles: directory not found: ${root}`);
    process.exit(1);
}

const files = listJsFiles(root).sort();
const graph = new Map(files.map((file) => [file, importsOf(file).filter((dep) => graphHas(files, dep))]));

function graphHas(list, file) {
    return list.includes(file);
}

const cycles = stronglyConnected(graph).filter((component) => {
    if (component.length > 1) return true;
    const only = component[0];
    return (graph.get(only) || []).includes(only);
});

const rel = (file) => path.relative(root, file) || file;

if (cycles.length === 0) {
    console.log(`check-cycles: ${files.length} files, 0 static circular imports`);
    process.exit(0);
}

console.error(`check-cycles: ${cycles.length} circular import group(s) in ${files.length} files`);
for (const component of cycles) {
    console.error(`- ${component.map(rel).sort().join(', ')}`);
}
process.exit(1);
