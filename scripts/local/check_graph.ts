// Validate a prerequisite-edge file against the tagged topics: unknown topics, self-loops, cycles.
// Usage: bun run scripts/local/check_graph.ts data/work/graph/<discipline>.json
import fs from 'fs';
import path from 'path';

const WORK = path.join(import.meta.dir, '..', '..', 'data', 'work');
const known = new Set<string>();
for (const f of fs.readdirSync(path.join(WORK, 'tags')).filter(f => f.endsWith('.json'))) {
    const t = JSON.parse(fs.readFileSync(path.join(WORK, 'tags', f), 'utf-8'));
    const c = JSON.parse(fs.readFileSync(path.join(WORK, 'chunks', f), 'utf-8'));
    for (const topic of t.topics) known.add(`${c.grade}|${c.subject}|${topic}`);
}
const file = process.argv[2];
if (!file) { console.error('usage: check_graph.ts <edges.json>'); process.exit(1); }
const edges = JSON.parse(fs.readFileSync(file, 'utf-8'));
if (!Array.isArray(edges)) { console.log('not a JSON array'); process.exit(1); }

let unknown = 0, self = 0, dup = 0;
const adj = new Map<string, string[]>();
const seen = new Set<string>();
for (const e of edges) {
    const a = `${e.pre_grade}|${e.pre_subject}|${e.pre_topic}`, b = `${e.post_grade}|${e.post_subject}|${e.post_topic}`;
    for (const k of [a, b]) if (!known.has(k)) { unknown++; console.log(`unknown topic: ${k}`); }
    if (a === b) { self++; console.log(`self-loop: ${a}`); }
    if (seen.has(a + '>' + b)) dup++;
    seen.add(a + '>' + b);
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push(b);
}
// cycle detection (DFS, colours)
const colour = new Map<string, number>();
let cycles = 0;
const visit = (n: string, stack: string[]) => {
    colour.set(n, 1);
    for (const m of adj.get(n) ?? []) {
        if (colour.get(m) === 1) { cycles++; console.log(`cycle: ${[...stack.slice(stack.indexOf(m)), n, m].join(' -> ')}`); }
        else if (!colour.get(m)) visit(m, [...stack, n]);
    }
    colour.set(n, 2);
};
for (const n of adj.keys()) if (!colour.get(n)) visit(n, []);
console.log(`${edges.length} edges, ${unknown} unknown topics, ${self} self-loops, ${dup} duplicates, ${cycles} cycles`);
process.exit(unknown || self || cycles ? 1 : 0);
