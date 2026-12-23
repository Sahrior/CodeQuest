const express = require("express");
const db = require("../config/db").promise();
const pool = require("../config/pool");
const requireAuth = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth("Admin"));

const MAX_PROBLEMS = 26; // A..Z
const MAX_TESTCASES = 100;

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);
const toNumber = (value) => Number(value) || 0;

const parseId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const parseList = (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
};

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const fail = (res, label, err) => {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
    console.log(`${label}:`, err);
    return res.status(500).json({ message: "Something went wrong on the server" });
};

const labelOf = (index) => String.fromCharCode(65 + index);

// draft | upcoming | live | ended
const STATE_SQL = `CASE
    WHEN c.status = 'draft' THEN 'draft'
    WHEN NOW() < c.start_time THEN 'upcoming'
    WHEN NOW() < c.end_time THEN 'live'
    ELSE 'ended' END`;

const difficultyOf = (avgRating) => {
    if (avgRating === null || avgRating === undefined) return null;
    if (avgRating < 1100) return "Easy";
    if (avgRating < 1700) return "Medium";
    return "Hard";
};

/* ---------------------------------------------------------------- validation */

const text = (value) => (typeof value === "string" ? value.replace(/\r\n/g, "\n") : "");

const parseTags = (value) => {
    const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
    const tags = list.map((t) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean);
    return [...new Set(tags)].slice(0, 10);
};

const intIn = (value, min, max, fallback) => {
    const n = Number(value);
    if (value === "" || value === null || value === undefined || !Number.isFinite(n)) return fallback;
    return Math.min(Math.max(Math.round(n), min), max);
};

function clean(body, publish) {
    const errors = [];
    const name = typeof body.contest_name === "string" ? body.contest_name.trim() : "";
    const start = new Date(body.start_time);
    const duration = Number(body.duration_min);

    if (!name) errors.push("Contest name is required");
    if (name.length > 200) errors.push("Contest name is too long (max 200 characters)");
    if (Number.isNaN(start.getTime())) errors.push("Start time is not valid");
    if (!Number.isInteger(duration) || duration < 5 || duration > 10080) {
        errors.push("Duration must be between 5 minutes and 7 days");
    }
    if (publish && start <= new Date()) errors.push("A published contest must start in the future");

    const rawProblems = Array.isArray(body.problems) ? body.problems : [];
    if (rawProblems.length > MAX_PROBLEMS) errors.push(`A contest can have at most ${MAX_PROBLEMS} problems`);
    if (publish && rawProblems.length === 0) errors.push("Add at least one problem before publishing");

    const problems = rawProblems.slice(0, MAX_PROBLEMS).map((p, index) => {
        const where = `Problem ${labelOf(index)}`;
        const rawTests = Array.isArray(p.testcases) ? p.testcases : [];

        const problem = {
            problem_id: parseId(p.problem_id),
            problem_name: typeof p.problem_name === "string" ? p.problem_name.trim() : "",
            tags: parseTags(p.tags),
            rating: intIn(p.problem_rating, 800, 3500, 800),
            points: intIn(p.points, 1, 10000, 100),
            time_limit_ms: intIn(p.time_limit_ms, 100, 15000, 1000),
            memory_limit_mb: intIn(p.memory_limit_mb, 16, 512, 256),
            statement: text(p.statement),
            input_format: text(p.input_format),
            output_format: text(p.output_format),
            constraints_text: text(p.constraints_text),
            editorial: text(p.editorial),
            testcases: rawTests.slice(0, MAX_TESTCASES).map((t) => ({
                input_data: text(t.input_data),
                expected_output: text(t.expected_output),
                is_sample: Boolean(t.is_sample),
                explanation: text(t.explanation),
            })),
        };

        if (!problem.problem_name) errors.push(`${where}: title is required`);
        if (problem.problem_name.length > 200) errors.push(`${where}: title is too long`);
        if (rawTests.length > MAX_TESTCASES) errors.push(`${where}: at most ${MAX_TESTCASES} test cases`);

        if (publish) {
            if (!problem.statement.trim()) errors.push(`${where}: write the problem statement`);
            if (!problem.input_format.trim()) errors.push(`${where}: describe the input format`);
            if (!problem.output_format.trim()) errors.push(`${where}: describe the output format`);
            if (problem.testcases.length === 0) errors.push(`${where}: add at least one test case`);
            if (!problem.testcases.some((t) => t.is_sample)) errors.push(`${where}: mark at least one test case as a sample`);

            problem.testcases.forEach((t, i) => {
                if (!t.expected_output.trim()) errors.push(`${where}, test ${i + 1}: expected output is empty`);
            });
        }

        return problem;
    });

    return { errors, data: { name, start, duration, is_rated: body.is_rated !== false, problems } };
}

/* -------------------------------------------------------------------- saving */

async function saveContest(adminId, contestId, data, publish) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const status = publish ? "published" : "draft";
        const end = new Date(data.start.getTime() + data.duration * 60000);
        let id = contestId;

        if (!id) {
            const [result] = await conn.query(
                `INSERT INTO contest (contest_name, is_job_contest, start_time, end_time, is_rated, created_by_admin, status)
                 VALUES (?, FALSE, ?, ?, ?, ?, ?)`,
                [data.name, data.start, end, data.is_rated, adminId, status]
            );
            id = result.insertId;
        } else {
            await conn.query(
                `UPDATE contest SET contest_name = ?, start_time = ?, end_time = ?, is_rated = ?, status = ?
                 WHERE contest_id = ?`,
                [data.name, data.start, end, data.is_rated, status, id]
            );
        }

        const [existingRows] = await conn.query("SELECT problem_id FROM contest_problem WHERE contest_id = ?", [id]);
        const existing = new Set(existingRows.map((r) => r.problem_id));

        for (const p of data.problems) {
            if (p.problem_id && !existing.has(p.problem_id)) {
                throw new HttpError(400, "A problem in the form does not belong to this contest");
            }
        }

        const keep = new Set(data.problems.map((p) => p.problem_id).filter(Boolean));
        const removed = [...existing].filter((pid) => !keep.has(pid));

        if (removed.length > 0) {
            await conn.query("DELETE FROM contest_problem WHERE contest_id = ? AND problem_id IN (?)", [id, removed]);
            // a removed problem is deleted for good unless another contest still uses it
            await conn.query(
                `DELETE FROM problem WHERE problem_id IN (?)
                 AND NOT EXISTS (SELECT 1 FROM contest_problem cp WHERE cp.problem_id = problem.problem_id)`,
                [removed]
            );
        }

        for (let index = 0; index < data.problems.length; index++) {
            const p = data.problems[index];
            const fields = [
                p.problem_name, p.rating, JSON.stringify(p.tags), p.statement, p.input_format,
                p.output_format, p.constraints_text || null, p.time_limit_ms, p.memory_limit_mb, p.editorial || null,
            ];
            let problemId = p.problem_id;

            if (problemId) {
                await conn.query(
                    `UPDATE problem SET problem_name = ?, problem_rating = ?, problem_tag = ?, statement = ?,
                            input_format = ?, output_format = ?, constraints_text = ?, time_limit_ms = ?,
                            memory_limit_mb = ?, editorial = ?
                     WHERE problem_id = ?`,
                    [...fields, problemId]
                );
            } else {
                const [result] = await conn.query(
                    `INSERT INTO problem (problem_name, problem_rating, problem_tag, statement, input_format,
                            output_format, constraints_text, time_limit_ms, memory_limit_mb, editorial, created_by)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [...fields, adminId]
                );
                problemId = result.insertId;
            }

            await conn.query(
                `INSERT INTO contest_problem (contest_id, problem_id, points, problem_order)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE points = VALUES(points), problem_order = VALUES(problem_order)`,
                [id, problemId, p.points, index]
            );

            await conn.query("DELETE FROM test_case WHERE problem_id = ?", [problemId]);

            if (p.testcases.length > 0) {
                await conn.query(
                    "INSERT INTO test_case (problem_id, input_data, expected_output, is_sample, explanation) VALUES ?",
                    [p.testcases.map((t) => [problemId, t.input_data, t.expected_output, t.is_sample, t.explanation || null])]
                );
            }
        }

        await conn.commit();
        return id;
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
}

async function loadContest(id) {
    const [row] = await query(
        `SELECT c.contest_id, c.contest_name, c.start_time, c.end_time, c.is_rated, c.status AS publish_status,
                c.is_job_contest, ${STATE_SQL} AS state
         FROM contest c WHERE c.contest_id = ?`,
        [id]
    );
    return row || null;
}

const isEditable = (contest) => contest.state === "draft" || contest.state === "upcoming";

/* -------------------------------------------------------------------- routes */

router.get("/contests", async (req, res) => {
    try {
        const [rows, summaryRows, flaggedRows] = await Promise.all([
            query(
                `SELECT c.contest_id, c.contest_name, c.start_time, c.end_time, c.is_rated, ${STATE_SQL} AS state,
                        TIMESTAMPDIFF(MINUTE, c.start_time, c.end_time) AS duration_min,
                        (SELECT COUNT(*) FROM contest_problem cp WHERE cp.contest_id = c.contest_id) AS problem_count,
                        (SELECT AVG(p.problem_rating) FROM contest_problem cp JOIN problem p ON p.problem_id = cp.problem_id
                          WHERE cp.contest_id = c.contest_id) AS avg_rating,
                        (SELECT COUNT(*) FROM contest_participant pt WHERE pt.contest_id = c.contest_id) AS participants,
                        (SELECT COUNT(*) FROM submission s WHERE s.contest_id = c.contest_id) AS submissions
                 FROM contest c
                 WHERE c.is_job_contest = FALSE AND c.created_by_company IS NULL
                 ORDER BY c.start_time DESC`
            ),
            query(
                `SELECT COUNT(*) AS total,
                        COALESCE(SUM(NOW() >= start_time AND NOW() < end_time AND status = 'published'), 0) AS live,
                        COALESCE(SUM(status = 'draft'), 0) AS drafts
                 FROM contest WHERE is_job_contest = FALSE AND created_by_company IS NULL`
            ),
            query("SELECT COUNT(*) AS flagged FROM submission_review WHERE is_flagged = TRUE").catch(() => [{ flagged: 0 }]),
        ]);

        const contests = rows.map((c) => ({
            ...c,
            problem_count: toNumber(c.problem_count),
            participants: toNumber(c.participants),
            submissions: toNumber(c.submissions),
            difficulty: difficultyOf(c.avg_rating === null ? null : Number(c.avg_rating)),
            editable: c.state === "draft" || c.state === "upcoming",
        }));

        res.json({
            summary: {
                total: toNumber(summaryRows[0].total),
                live: toNumber(summaryRows[0].live),
                drafts: toNumber(summaryRows[0].drafts),
                participants: contests.reduce((sum, c) => sum + c.participants, 0),
                flagged: toNumber(flaggedRows[0].flagged),
            },
            contests,
        });
    } catch (err) {
        fail(res, "Admin contests error", err);
    }
});

// Full contest with every problem and every test case, for the edit form.
router.get("/contests/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await loadContest(id);
        if (!contest) return res.status(404).json({ message: "Contest not found" });

        const problems = await query(
            `SELECT p.*, cp.points, cp.problem_order
             FROM contest_problem cp JOIN problem p ON p.problem_id = cp.problem_id
             WHERE cp.contest_id = ? ORDER BY cp.problem_order, p.problem_id`,
            [id]
        );

        const ids = problems.map((p) => p.problem_id);
        const tests = ids.length
            ? await query(
                  `SELECT test_case_id, problem_id, input_data, expected_output, is_sample, explanation
                   FROM test_case WHERE problem_id IN (?) ORDER BY is_sample DESC, test_case_id`,
                  [ids]
              )
            : [];

        res.json({
            contest: { ...contest, editable: isEditable(contest) },
            problems: problems.map((p) => ({
                problem_id: p.problem_id,
                problem_name: p.problem_name,
                tags: parseList(p.problem_tag),
                problem_rating: p.problem_rating,
                points: p.points,
                time_limit_ms: p.time_limit_ms,
                memory_limit_mb: p.memory_limit_mb,
                statement: p.statement,
                input_format: p.input_format,
                output_format: p.output_format,
                constraints_text: p.constraints_text || "",
                editorial: p.editorial || "",
                testcases: tests
                    .filter((t) => t.problem_id === p.problem_id)
                    .map((t) => ({
                        input_data: t.input_data,
                        expected_output: t.expected_output,
                        is_sample: Boolean(t.is_sample),
                        explanation: t.explanation || "",
                    })),
            })),
        });
    } catch (err) {
        fail(res, "Admin contest load error", err);
    }
});

// body.publish = true publishes, false saves as a draft
router.post("/contests", async (req, res) => {
    const publish = req.body.publish === true;
    const { errors, data } = clean(req.body, publish);
    if (errors.length > 0) return res.status(400).json({ message: errors[0], errors });

    try {
        const id = await saveContest(req.user.id, null, data, publish);
        res.status(201).json({ contest_id: id, status: publish ? "published" : "draft" });
    } catch (err) {
        fail(res, "Admin contest create error", err);
    }
});

router.put("/contests/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid contest id" });

    const publish = req.body.publish === true;
    const { errors, data } = clean(req.body, publish);
    if (errors.length > 0) return res.status(400).json({ message: errors[0], errors });

    try {
        const contest = await loadContest(id);
        if (!contest) return res.status(404).json({ message: "Contest not found" });
        if (!isEditable(contest)) {
            return res.status(409).json({ message: "A live or finished contest can no longer be edited" });
        }

        await saveContest(req.user.id, id, data, publish);
        res.json({ contest_id: id, status: publish ? "published" : "draft" });
    } catch (err) {
        fail(res, "Admin contest update error", err);
    }
});

// Ends a live contest right now. Its problems move to the students' practice page.
router.post("/contests/:id/end", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const [result] = await db.query(
            `UPDATE contest SET end_time = NOW()
             WHERE contest_id = ? AND status = 'published' AND start_time < NOW() AND end_time > NOW()`,
            [id]
        );

        if (result.affectedRows === 0) return res.status(409).json({ message: "Only a live contest can be ended" });
        res.json({ message: "Contest ended" });
    } catch (err) {
        fail(res, "Admin contest end error", err);
    }
});

router.delete("/contests/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await loadContest(id);
        if (!contest) return res.status(404).json({ message: "Contest not found" });
        if (!isEditable(contest)) {
            return res.status(409).json({ message: "Only drafts and upcoming contests can be deleted" });
        }

        const linked = await query("SELECT problem_id FROM contest_problem WHERE contest_id = ?", [id]);
        await db.query("DELETE FROM contest WHERE contest_id = ?", [id]); // contest_problem rows cascade

        if (linked.length > 0) {
            await db.query(
                `DELETE FROM problem WHERE problem_id IN (?)
                 AND NOT EXISTS (SELECT 1 FROM contest_problem cp WHERE cp.problem_id = problem.problem_id)`,
                [linked.map((r) => r.problem_id)]
            );
        }

        res.json({ message: "Contest deleted" });
    } catch (err) {
        fail(res, "Admin contest delete error", err);
    }
});

router.get("/contests/:id/stats", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await loadContest(id);
        if (!contest) return res.status(404).json({ message: "Contest not found" });

        const [totals, problems, verdicts, standings] = await Promise.all([
            query(
                `SELECT (SELECT COUNT(*) FROM contest_participant WHERE contest_id = ?) AS participants,
                        COUNT(*) AS submissions,
                        COALESCE(SUM(verdict = 'accepted'), 0) AS accepted
                 FROM submission WHERE contest_id = ?`,
                [id, id]
            ),
            query(
                `SELECT cp.problem_id, cp.points, p.problem_name,
                        (SELECT COUNT(*) FROM submission s WHERE s.contest_id = cp.contest_id AND s.problem_id = cp.problem_id) AS attempts,
                        (SELECT COUNT(DISTINCT s.student_id) FROM submission s
                          WHERE s.contest_id = cp.contest_id AND s.problem_id = cp.problem_id AND s.verdict = 'accepted') AS solved_by
                 FROM contest_problem cp JOIN problem p ON p.problem_id = cp.problem_id
                 WHERE cp.contest_id = ? ORDER BY cp.problem_order, cp.problem_id`,
                [id]
            ),
            query("SELECT verdict, COUNT(*) AS count FROM submission WHERE contest_id = ? GROUP BY verdict", [id]),
            query(
                `SELECT s.student_id, s.name, cp.total_score
                 FROM contest_participant cp JOIN student s ON s.student_id = cp.student_id
                 WHERE cp.contest_id = ? ORDER BY cp.total_score DESC, cp.registered_at ASC LIMIT 10`,
                [id]
            ),
        ]);

        res.json({
            contest: { ...contest, editable: isEditable(contest) },
            totals: {
                participants: toNumber(totals[0].participants),
                submissions: toNumber(totals[0].submissions),
                accepted: toNumber(totals[0].accepted),
            },
            problems: problems.map((p, i) => ({
                label: labelOf(i),
                problem_id: p.problem_id,
                problem_name: p.problem_name,
                points: p.points,
                attempts: toNumber(p.attempts),
                solved_by: toNumber(p.solved_by),
            })),
            verdicts: verdicts.map((v) => ({ verdict: v.verdict, count: toNumber(v.count) })),
            top: standings.map((s, i) => ({ rank: i + 1, student_id: s.student_id, name: s.name, score: s.total_score })),
        });
    } catch (err) {
        fail(res, "Admin contest stats error", err);
    }
});

module.exports = router;