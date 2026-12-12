// List every tagged chapter's topics, for building the prerequisite graph.
// Usage: bun run scripts/local/topics.ts [book_code_prefix ...]   e.g. iesc1 jesc1 keph
import fs from 'fs';
import path from 'path';

const WORK = path.join(import.meta.dir, '..', '..', 'data', 'work');
const prefixes = process.argv.slice(2);
for (const f of fs.readdirSync(path.join(WORK, 'tags')).filter(f => f.endsWith('.json')).sort()) {
    if (prefixes.length && !prefixes.some(p => f.startsWith(p))) continue;
    const t = JSON.parse(fs.readFileSync(path.join(WORK, 'tags', f), 'utf-8'));
    const c = JSON.parse(fs.readFileSync(path.join(WORK, 'chunks', f), 'utf-8'));
    console.log(`\n## grade=${c.grade} subject=${c.subject} chapter=${c.chapter} (${f.replace('.json', '')}) ${t.chapter_title}`);
    for (const topic of t.topics) if (topic !== 'Summary' && topic !== 'Exercises') console.log(`- ${topic}`);
}
