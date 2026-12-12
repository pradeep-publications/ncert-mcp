# Tagging brief (for the agents that tag NCERT chunks)

You are tagging chunks of NCERT textbook chapters so an MCP server can offer topic maps,
Bloom's-level filters and prerequisite graphs. Work in `/home/user/ncert-mcp`.

## Input
- `data/work/chunks/<id>.json`: one chapter. `chunks` is an array of ~2000-character text
  windows (200-char overlap) in reading order; their array index is the chunk index.
- Read a chapter with `bun run scripts/local/digest.ts <id>`: the chapter opening, the
  numbered section headings detected, and for each chunk `[index]`, any headings inside it and
  its first 600 characters. When a chunk's start is not enough to judge it, print the full
  chunk: `bun -e "console.log(require('./data/work/chunks/<id>.json').chunks[N])"`.
  Do not read the whole JSON file in one go; it is large.

## Output
Write `data/work/tags/<id>.json` for each chapter (create the folder if needed):

```json
{
  "source_file": "iemh101.pdf",
  "chapter_title": "Orienting Yourself: The Use of Coordinates",
  "topics": ["Introduction to Coordinates", "The Cartesian Coordinate System", "..."],
  "tags": [
    {"i": 0, "topic": "Introduction to Coordinates", "bloom_level": "understand", "difficulty": "easy"}
  ]
}
```

Rules:
- `chapter_title`: the chapter's real title as printed (fix PDF line breaks; no "Chapter 1" prefix).
- `topics`: 3–12 per chapter (do not invent splits just to reach a count), in chapter order, taken from the chapter's own section
  headings with the number removed ("1.3 The 2-d Cartesian Coordinate System" →
  "The 2-D Cartesian Coordinate System"). Merge trivial or tiny sections into a neighbour.
  Use the standard textbook name so the same concept is named the same way across books.
  Add "Exercises" only if there is a substantial exercise block that does not belong to one
  section, and "Summary" for the end-of-chapter summary. Every topic must be used by at least one chunk.
- `tags`: exactly one entry per chunk index, 0 … n-1, none missing or repeated.
  - `topic`: exactly one string from `topics`: the section the chunk mainly teaches. A chunk
    straddling two sections takes the one most of its text belongs to. Exercise questions take
    the section they test when that is clear.
  - `bloom_level`: one of remember, understand, apply, analyze, evaluate, create — the highest
    level the chunk's content asks of a student. Plain definitions and facts → remember;
    explanation of ideas → understand; worked examples and numerical problems → apply;
    comparing, deriving or reasoning about why → analyze; judging, justifying → evaluate;
    designing, open-ended projects → create.
  - `difficulty`: easy, medium or hard for a student of that grade.
- Write the JSON with a script or heredoc, not by hand-typing hundreds of lines into an editor
  if that is error-prone; any method is fine as long as the file is valid.

## Check before you finish
Run `bun run scripts/local/check_tags.ts <prefix>` for your files (e.g. `iemh1`). It must say
`0 failing`. Fix anything it reports. Do not edit chunk files or any other files.

## Report
Reply with one line per chapter: id, chapter_title, number of topics, and anything odd
(garbled text, chunks that are only figures or answer keys). Keep it short.
