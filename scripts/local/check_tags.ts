// Validate tag files against their chunk files.
// Usage: bun run scripts/local/check_tags.ts [source_file_prefix ...]   e.g. iemh1  or  kebo101 kebo102
import fs from 'fs';
import path from 'path';

const WORK = path.join(import.meta.dir, '..', '..', 'data', 'work');
const BLOOM = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];
const DIFF = ['easy', 'medium', 'hard'];
const prefixes = process.argv.slice(2);

let bad = 0, ok = 0;
for (const f of fs.readdirSync(path.join(WORK, 'chunks')).filter(f => f.endsWith('.json')).sort()) {
    if (prefixes.length && !prefixes.some(p => f.startsWith(p))) continue;
    const c = JSON.parse(fs.readFileSync(path.join(WORK, 'chunks', f), 'utf-8'));
    const tp = path.join(WORK, 'tags', f);
    const errs: string[] = [];
    if (!fs.existsSync(tp)) errs.push('missing tag file');
    else {
        let t: any;
        try { t = JSON.parse(fs.readFileSync(tp, 'utf-8')); } catch (e) { errs.push('invalid JSON: ' + (e as Error).message); }
        if (t) {
            if (!t.chapter_title || /^chapter \d+$/i.test(t.chapter_title)) errs.push('chapter_title missing');
            if (!Array.isArray(t.topics) || t.topics.length === 0) errs.push('topics list missing');
            const topics = new Set(t.topics ?? []);
            const seen = new Set<number>();
            for (const x of t.tags ?? []) {
                if (typeof x.i !== 'number' || x.i < 0 || x.i >= c.chunks.length) { errs.push(`bad index ${x.i}`); continue; }
                if (seen.has(x.i)) errs.push(`duplicate index ${x.i}`);
                seen.add(x.i);
                if (!topics.has(x.topic)) errs.push(`chunk ${x.i}: topic "${x.topic}" not in topics list`);
                if (!BLOOM.includes(x.bloom_level)) errs.push(`chunk ${x.i}: bloom_level "${x.bloom_level}"`);
                if (!DIFF.includes(x.difficulty)) errs.push(`chunk ${x.i}: difficulty "${x.difficulty}"`);
            }
            for (let i = 0; i < c.chunks.length; i++) if (!seen.has(i)) errs.push(`chunk ${i} untagged`);
        }
    }
    if (errs.length) { bad++; console.log(`FAIL ${f}: ${errs.slice(0, 8).join('; ')}${errs.length > 8 ? ` (+${errs.length - 8} more)` : ''}`); }
    else { ok++; console.log(`ok   ${f}`); }
}
console.log(`${ok} ok, ${bad} failing`);
process.exit(bad ? 1 : 0);
