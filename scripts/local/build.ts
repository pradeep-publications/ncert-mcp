// Build data/content.db from data/work/{chunks,tags,graph}.
// Schema is reconstructed from the queries in src/tools/*.ts (the upstream repo ships none).
// Run: bun run scripts/local/build.ts
import fs from 'fs';
import path from 'path';
import { Database } from 'bun:sqlite';

const ROOT = path.join(import.meta.dir, '..', '..');
const WORK = path.join(ROOT, 'data', 'work');
const DB_PATH = path.join(ROOT, 'data', 'content.db');

const BLOOM = new Set(['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create']);
const DIFF = new Set(['easy', 'medium', 'hard']);

if (fs.existsSync(DB_PATH)) fs.rmSync(DB_PATH);
const db = new Database(DB_PATH);
db.exec(`
PRAGMA journal_mode = DELETE;
CREATE TABLE content_chunks (
  id INTEGER PRIMARY KEY,
  source_file TEXT NOT NULL, grade INTEGER NOT NULL, subject TEXT NOT NULL,
  chapter INTEGER NOT NULL, chunk_index INTEGER NOT NULL, text TEXT NOT NULL,
  bloom_level TEXT, topic TEXT, difficulty TEXT,
  UNIQUE (source_file, chunk_index)
);
CREATE INDEX idx_chunks_gsc ON content_chunks (grade, subject, chapter, chunk_index);
CREATE VIRTUAL TABLE content_chunks_fts USING fts5 (
  text, topic,
  source_file UNINDEXED, grade UNINDEXED, subject UNINDEXED, chapter UNINDEXED,
  chunk_index UNINDEXED, bloom_level UNINDEXED, difficulty UNINDEXED,
  tokenize = 'porter unicode61'
);
CREATE TABLE content_items (
  id INTEGER PRIMARY KEY, book_code TEXT NOT NULL, grade INTEGER NOT NULL,
  subject TEXT NOT NULL, chapter_num INTEGER NOT NULL, title TEXT, book_title TEXT,
  UNIQUE (book_code, chapter_num)
);
CREATE TABLE curriculum_edges (
  id INTEGER PRIMARY KEY,
  pre_grade INTEGER, pre_subject TEXT, pre_chapter INTEGER, pre_topic TEXT NOT NULL,
  post_grade INTEGER, post_subject TEXT, post_chapter INTEGER, post_topic TEXT NOT NULL,
  confidence REAL, rationale TEXT,
  UNIQUE (pre_grade, pre_subject, pre_topic, post_grade, post_subject, post_topic)
);
CREATE INDEX idx_edges_post ON curriculum_edges (post_topic, post_grade, post_subject);
CREATE TABLE question_bank (
  id INTEGER PRIMARY KEY, grade INTEGER, subject TEXT, chapter INTEGER, topic TEXT,
  question_type TEXT, bloom_level TEXT, difficulty TEXT, marks INTEGER,
  question TEXT, answer TEXT, marking_scheme TEXT, distractors TEXT,
  times_used INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
);
`);

const insChunk = db.prepare(`INSERT INTO content_chunks (source_file, grade, subject, chapter, chunk_index, text, bloom_level, topic, difficulty) VALUES (?,?,?,?,?,?,?,?,?)`);
const insFts = db.prepare(`INSERT INTO content_chunks_fts (text, topic, source_file, grade, subject, chapter, chunk_index, bloom_level, difficulty) VALUES (?,?,?,?,?,?,?,?,?)`);
const insItem = db.prepare(`INSERT INTO content_items (book_code, grade, subject, chapter_num, title, book_title) VALUES (?,?,?,?,?,?)`);
const insEdge = db.prepare(`INSERT OR IGNORE INTO curriculum_edges (pre_grade, pre_subject, pre_chapter, pre_topic, post_grade, post_subject, post_chapter, post_topic, confidence, rationale) VALUES (?,?,?,?,?,?,?,?,?,?)`);

const problems: string[] = [];
let nChunks = 0, nTagged = 0;
// (grade|subject|topic) -> chapter, to validate graph edges
const topicIndex = new Map<string, number>();

db.transaction(() => {
    for (const f of fs.readdirSync(path.join(WORK, 'chunks')).filter(f => f.endsWith('.json')).sort()) {
        const c = JSON.parse(fs.readFileSync(path.join(WORK, 'chunks', f), 'utf-8'));
        const tagPath = path.join(WORK, 'tags', f);
        const t = fs.existsSync(tagPath) ? JSON.parse(fs.readFileSync(tagPath, 'utf-8')) : null;
        if (!t) problems.push(`no tags for ${f}`);
        const tagByIndex = new Map<number, any>((t?.tags ?? []).map((x: any) => [x.i, x]));
        insItem.run(c.book_code, c.grade, c.subject, c.chapter, t?.chapter_title ?? `Chapter ${c.chapter}`, c.book_title);
        c.chunks.forEach((raw: string, i: number) => {
            // Strip NCERT page footers; chunk indexes (and so the tags) are unchanged.
            // Also collapse phrases printed 3+ times in a row (the PDFs fake bold by overprinting).
            const text = raw.replace(/^\s*Reprint 20\d\d-\d\d\s*$/gm, '')
                .replace(/(\S(?:[^\n]{0,80}?\S)?)(?:\s+\1){2,}/g, '$1')
                .replace(/\n{3,}/g, '\n\n').trim();
            const tag = tagByIndex.get(i) ?? {};
            // search_content's bloom_level filter uses the British spelling 'analyse'
            const bloom = BLOOM.has(tag.bloom_level) ? (tag.bloom_level === 'analyze' ? 'analyse' : tag.bloom_level) : 'understand';
            const diff = DIFF.has(tag.difficulty) ? tag.difficulty : 'medium';
            const topic = (typeof tag.topic === 'string' && tag.topic.trim()) ? tag.topic.trim() : 'General';
            if (tagByIndex.has(i)) nTagged++; else if (t) problems.push(`${f} chunk ${i} untagged`);
            insChunk.run(c.source_file, c.grade, c.subject, c.chapter, i, text, bloom, topic, diff);
            insFts.run(text, topic, c.source_file, c.grade, c.subject, c.chapter, i, bloom, diff);
            topicIndex.set(`${c.grade}|${c.subject.toLowerCase()}|${topic}`, c.chapter);
            nChunks++;
        });
    }

    const graphDir = path.join(WORK, 'graph');
    let nEdges = 0, dropped = 0;
    if (fs.existsSync(graphDir)) {
        for (const f of fs.readdirSync(graphDir).filter(f => f.endsWith('.json')).sort()) {
            const edges = JSON.parse(fs.readFileSync(path.join(graphDir, f), 'utf-8'));
            for (const e of edges) {
                const preCh = topicIndex.get(`${e.pre_grade}|${String(e.pre_subject).toLowerCase()}|${e.pre_topic}`);
                const postCh = topicIndex.get(`${e.post_grade}|${String(e.post_subject).toLowerCase()}|${e.post_topic}`);
                if (preCh === undefined || postCh === undefined) { dropped++; continue; }
                insEdge.run(e.pre_grade, e.pre_subject, preCh, e.pre_topic, e.post_grade, e.post_subject, postCh,
                    e.post_topic, Number(e.confidence ?? 0.8), e.rationale ?? '');
                nEdges++;
            }
        }
    }
    console.log(`edges: ${nEdges} inserted, ${dropped} dropped (topic not found)`);
})();

db.exec('VACUUM');
console.log(`chunks: ${nChunks}, tagged: ${nTagged}`);
if (problems.length) console.log(`problems (${problems.length}):\n  ` + problems.slice(0, 30).join('\n  '));
