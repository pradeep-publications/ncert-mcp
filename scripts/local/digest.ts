// Print a compact digest of one chapter for tagging: the chapter opening, the numbered
// section headings found in the text, and for each chunk its index, any headings inside it
// and its first ~600 characters.
// Usage: bun run scripts/local/digest.ts iemh101 [chars-per-chunk]
import fs from 'fs';
import path from 'path';

const id = process.argv[2];
const per = Number(process.argv[3] ?? 600);
if (!id) { console.error('usage: digest.ts <source_file_without_.pdf> [chars]'); process.exit(1); }
const c = JSON.parse(fs.readFileSync(path.join(import.meta.dir, '..', '..', 'data', 'work', 'chunks', `${id}.json`), 'utf-8'));

const HEADING = /^(\d{1,2}(?:\.\d{1,2}){1,2})\.?\s+([A-Z][^\n]{2,90})$/;
const headingsIn = (t: string) => t.split('\n').map(l => l.trim()).filter(l => HEADING.test(l));

console.log(`# ${c.source_file} | Grade ${c.grade} | ${c.subject} | ${c.book_title} | Chapter ${c.chapter} | ${c.chunks.length} chunks`);
console.log(`\n## Opening\n${c.opening_text.slice(0, 700)}\n`);
const all = [...new Set(c.chunks.flatMap(headingsIn))];
console.log(`## Section headings found\n${all.join('\n') || '(none detected)'}\n`);
console.log('## Chunks');
c.chunks.forEach((t: string, i: number) => {
    const h = headingsIn(t);
    console.log(`\n[${i}]${h.length ? ' headings: ' + h.join(' | ') : ''}\n${t.slice(0, per).replace(/\n/g, ' ')}`);
});
