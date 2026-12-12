export async function getPrerequisites(db: D1Database, topic: string, grade: number, subject: string) {
    const sql = `
        SELECT pre_grade, pre_subject, pre_chapter, pre_topic, rationale, confidence
        FROM curriculum_edges
        WHERE post_topic = ?
          AND post_grade = ?
          AND post_subject = ?
        ORDER BY pre_grade DESC, confidence DESC
    `;
    try {
        const { results } = await db.prepare(sql).bind(topic, grade, subject).all();
        return {
            target: { topic, grade, subject },
            prerequisites: results || []
        };
    } catch (e: any) {
        return {
            target: { topic, grade, subject },
            prerequisites: [],
            error: e.message
        };
    }
}

export async function getLearningPath(db: D1Database, topic: string, grade: number, subject: string) {
    // Collect every prerequisite up to 6 levels back, then order them topologically so each
    // topic comes after everything it depends on (ties: lower grade first, then deeper first).
    // Upstream reversed a BFS order, which is not a valid study order once topics share ancestors.
    type Node = { topic: string; grade: number; subject: string; depth: number };
    const keyOf = (n: { topic: string; grade: number; subject: string }) => `${n.grade}|${n.subject}|${n.topic}`;
    const nodes = new Map<string, Node>();
    const preds = new Map<string, Set<string>>();   // node -> its direct prerequisites (within the set)
    const queue: Node[] = [{ topic, grade, subject, depth: 0 }];
    nodes.set(keyOf(queue[0]!), queue[0]!);

    try {
        while (queue.length > 0) {
            const current = queue.shift()!;
            const ck = keyOf(current);
            if (!preds.has(ck)) preds.set(ck, new Set());
            if (current.depth >= 6) continue; // safety cap

            const sql = `
                SELECT pre_grade, pre_subject, pre_topic
                FROM curriculum_edges
                WHERE post_topic = ?
                  AND post_grade = ?
                  AND post_subject = ?
                ORDER BY confidence DESC
            `;
            const { results } = await db.prepare(sql).bind(current.topic, current.grade, current.subject).all();
            for (const p of (results || []) as any[]) {
                const pn: Node = { topic: p.pre_topic, grade: p.pre_grade, subject: p.pre_subject, depth: current.depth + 1 };
                const pk = keyOf(pn);
                preds.get(ck)!.add(pk);
                const seen = nodes.get(pk);
                if (!seen) { nodes.set(pk, pn); queue.push(pn); }
                else if (pn.depth > seen.depth) seen.depth = pn.depth;
            }
        }

        // Kahn's algorithm over the collected subgraph.
        const remaining = new Map<string, number>();
        const dependents = new Map<string, string[]>();
        for (const [k, ps] of preds) {
            remaining.set(k, ps.size);
            for (const p of ps) {
                if (!dependents.has(p)) dependents.set(p, []);
                dependents.get(p)!.push(k);
                if (!preds.has(p)) { preds.set(p, new Set()); remaining.set(p, 0); }
            }
        }
        const order: Node[] = [];
        const ready = [...remaining].filter(([, n]) => n === 0).map(([k]) => k);
        const cmp = (a: string, b: string) => {
            const x = nodes.get(a)!, y = nodes.get(b)!;
            return x.grade - y.grade || y.depth - x.depth || x.subject.localeCompare(y.subject) || x.topic.localeCompare(y.topic);
        };
        while (ready.length) {
            ready.sort(cmp);
            const k = ready.shift()!;
            order.push(nodes.get(k)!);
            for (const d of dependents.get(k) ?? []) {
                remaining.set(d, remaining.get(d)! - 1);
                if (remaining.get(d) === 0) ready.push(d);
            }
        }

        const path = order.map((n, i) => ({ step: i + 1, topic: n.topic, grade: n.grade, subject: n.subject, depth: n.depth }));
        return {
            target: { topic, grade, subject },
            total_steps: path.length,
            path
        };
    } catch (e: any) {
        return {
            target: { topic, grade, subject },
            total_steps: 0,
            path: [],
            error: e.message
        };
    }
}
