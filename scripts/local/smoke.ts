// Start the MCP server over stdio, as Claude Code does, and call each read-only tool once.
// Usage: bun run scripts/local/smoke.ts
import path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = path.join(import.meta.dir, '..', '..');
const client = new Client({ name: 'smoke', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: 'bun', args: ['run', path.join(root, 'src', 'mcp.ts')], cwd: '/' }));

const { tools } = await client.listTools();
console.log('tools:', tools.map(t => t.name).join(', '));

const call = async (name: string, args: Record<string, unknown>) => {
    const r: any = await client.callTool({ name, arguments: args });
    const text: string = r.content?.[0]?.text ?? '';
    console.log(`\n== ${name} ${JSON.stringify(args)}${r.isError ? ' [ERROR]' : ''}\n${text.slice(0, 600)}${text.length > 600 ? ` … (${text.length} chars)` : ''}`);
    return text;
};

let failed = 0;
const expect = (ok: boolean, what: string) => { if (!ok) { failed++; console.log(`!! FAIL: ${what}`); } };

const books = JSON.parse(await call('list_books', {}));
expect(books.length > 0, 'list_books returned books');
const b = books[0];
const topics = JSON.parse(await call('list_topics', { grade: b.grade, subject: b.subject }));
expect(topics.length > 0 && !/^Chapter \d+$/.test(topics[0].chapter_title), 'list_topics has real titles');
const ch = JSON.parse(await call('get_chapter', { grade: b.grade, subject: b.subject, chapter: 1 }));
expect(ch.source === 'database_reconstructed' && ch.text.length > 1000, 'get_chapter returns text');
expect(!(await call('get_chapter_metadata', { grade: b.grade, subject: b.subject, chapter: 1 })).includes('error'), 'metadata');
const map = JSON.parse(await call('get_curriculum_map', { grade: b.grade, subject: b.subject }));
expect(map.chapters?.length > 0, 'curriculum map');
const hits = JSON.parse(await call('search_content', { query: 'coordinates distance', top_k: 3 }));
expect(hits.length > 0, 'search_content hits');
const kw = await call('search_chapters', { query: 'photosynthesis' });
expect(kw.length > 2, 'search_chapters');
if (hits[0]) {
    const pre = JSON.parse(await call('get_prerequisites', { topic: hits[0].topic, grade: hits[0].grade, subject: hits[0].subject }));
    expect(Array.isArray(pre.prerequisites), 'get_prerequisites');
    await call('get_learning_path', { topic: hits[0].topic, grade: hits[0].grade, subject: hits[0].subject });
}
await client.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
