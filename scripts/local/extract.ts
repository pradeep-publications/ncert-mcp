// Extract text from downloaded NCERT PDFs and chunk it exactly as src/pipeline.ts does
// (2000-char chunks, 200-char overlap). Writes one JSON file per chapter to data/work/chunks/
// for tagging. Run: bun run scripts/local/extract.ts
import fs from 'fs';
import path from 'path';
import { PDFParse } from 'pdf-parse';

const ROOT = path.join(import.meta.dir, '..', '..');
const PDF_DIR = path.join(ROOT, 'data', 'raw', 'ncert_pdfs');
const OUT_DIR = path.join(ROOT, 'data', 'work', 'chunks');
fs.mkdirSync(OUT_DIR, { recursive: true });

type Book = { code: string; grade: number; subject: string; book_title: string };
const books: Book[] = fs.readFileSync(path.join(import.meta.dir, 'books.tsv'), 'utf-8')
    .trim().split('\n').slice(1).map(l => {
        const [code, grade, subject, , book_title] = l.split('\t');
        return { code: code!, grade: Number(grade), subject: subject!, book_title: book_title! };
    });

function chunkText(text: string, maxChars = 2000, overlap = 200): string[] {
    const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 0);
    const chunks: string[] = [];
    let current = '';
    for (const para of paragraphs) {
        if (current.length + para.length > maxChars && current.length > 0) {
            chunks.push(current);
            current = current.slice(current.length - overlap);
        }
        current += (current ? '\n\n' : '') + para;
        while (current.length > maxChars) {
            chunks.push(current.substring(0, maxChars));
            current = current.substring(maxChars - overlap);
        }
    }
    if (current.length > 50) chunks.push(current);
    return chunks;
}

async function extract(pdfPath: string): Promise<string> {
    const parser = new PDFParse(new Uint8Array(fs.readFileSync(pdfPath)));
    const warn = console.warn;
    console.warn = () => {};
    try { return (await parser.getText()).text; } finally { console.warn = warn; }
}

let total = 0;
for (const b of books) {
    const dir = path.join(PDF_DIR, b.code);
    if (!fs.existsSync(dir)) continue;
    const pdfs = fs.readdirSync(dir).filter(f => /^[a-z]{4}\d\d\d\.pdf$/.test(f)).sort();
    for (const f of pdfs) {
        const out = path.join(OUT_DIR, f.replace('.pdf', '.json'));
        if (fs.existsSync(out)) continue;
        const chapter = Number(f.slice(5, 7));
        try {
            // Chapters with a broken text layer are OCR'd by scripts/local/ocr.sh first.
            const ocr = path.join(ROOT, 'data', 'raw', 'ocr', f.replace('.pdf', '.txt'));
            const raw = fs.existsSync(ocr) ? fs.readFileSync(ocr, 'utf-8') : await extract(path.join(dir, f));
            const text = raw
                .replace(/-- \d+ of \d+ --/g, '')      // pdf-parse page markers
                .replace(/\t+/g, ' ')                     // pdf-parse emits tabs between words
                .replace(/ {2,}/g, ' ')
                .replace(/ +\n/g, '\n');
            const chunks = chunkText(text);
            fs.writeFileSync(out, JSON.stringify({
                source_file: f, book_code: b.code, book_title: b.book_title,
                grade: b.grade, subject: b.subject, chapter,
                opening_text: text.slice(0, 1500), chunks,
            }, null, 1));
            total += chunks.length;
            console.log(`${f}: ${chunks.length} chunks`);
        } catch (e) {
            console.error(`FAILED ${f}: ${(e as Error).message}`);
        }
    }
}
console.log(`done, ${total} new chunks`);
