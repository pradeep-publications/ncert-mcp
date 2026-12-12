# Prerequisite-graph brief (for the agents that build curriculum edges)

The MCP server's `get_prerequisites` and `get_learning_path` tools read edges
"to learn POST_TOPIC you should first know PRE_TOPIC". Work in `/home/user/ncert-mcp`.

## Input
`bun run scripts/local/topics.ts <book prefixes>` lists, per chapter, its grade, subject string,
chapter number, title and topics (Summary/Exercises omitted). Topic strings are exact keys.
To check what a topic actually covers, `bun run scripts/local/digest.ts <id>` shows the chapter.

## Output
Write one JSON array to `data/work/graph/<discipline>.json`:

```json
[
  {"pre_grade": 9, "pre_subject": "Science", "pre_topic": "Uniform and Non-uniform Motion",
   "post_grade": 11, "post_subject": "Physics_1", "post_topic": "Instantaneous Velocity and Speed",
   "confidence": 0.9, "rationale": "Instantaneous velocity refines the average speed met in Class 9."}
]
```

Rules:
- `pre_*` and `post_*` must copy grade, subject and topic EXACTLY as topics.ts prints them
  (the build drops any edge whose topic it cannot find). Subjects look like `Science`,
  `Mathematics`, `Physics_1`, `Chemistry_2`, `Mathematics_1`.
- Only real conceptual dependencies: the post topic cannot be properly understood without the
  pre topic. Not "comes earlier in the book", not "is related to".
- Link to the nearest prerequisite, not to every ancestor (if A → B → C, do not also add A → C);
  `get_learning_path` follows the chain itself. Prefer cross-grade edges (Class 9/10 → 11 → 12)
  and cross-chapter edges; within-chapter edges only where a section truly builds on an earlier one.
- Every Class 11 and 12 topic that has an obvious prerequisite in the books listed should get
  at least one incoming edge. Aim for roughly 1–3 incoming edges per such topic.
- Cross-discipline edges are welcome where they are real (e.g. Class 11 Maths
  "Limits and Derivatives" topics → Class 11 Physics motion topics), but the pre topic must be in
  the listing you were given.
- `confidence`: 0.6–1.0. `rationale`: one short sentence.
- Never point an edge from a topic to itself, and do not create cycles.

## Check before you finish
Run `bun run scripts/local/check_graph.ts data/work/graph/<discipline>.json`; it must report
0 unknown topics and 0 cycles. Fix anything it reports. Do not edit other files.

## Report
Reply with the number of edges, how many Class 11/12 topics got no incoming edge (and whether
that is right, e.g. genuinely new ideas), and anything odd. Keep it short.
