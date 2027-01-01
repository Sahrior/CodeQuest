const express = require("express");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");
const { HttpError, labelOf, clean, saveContest, loadProblems } = require("../utils/contestStore");

const router = express.Router();
router.use(requireAuth("Admin"));

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);
const toNumber = (value) => Number(value) || 0;

const parseId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const fail = (res, label, err) => {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
    console.log(`${label}:`, err);
    return res.status(500).json({ message: "Something went wrong on the server" });
};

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

        res.json({
            contest: { ...contest, editable: isEditable(contest) },
            problems: await loadProblems(id),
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
        const id = await saveContest({ adminId: req.user.id }, null, data, publish);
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

        await saveContest({ adminId: req.user.id }, id, data, publish);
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

        // deleting it would silently turn the job into one with no CV limit
        const jobs = await query("SELECT 1 FROM job WHERE contest_id = ?", [id]);
        if (jobs.length > 0) {
            return res.status(409).json({ message: "A job post uses this contest, so it cannot be deleted" });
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
                        (SELECT COUNT(DISTINCT s.student_id) FROM counted_submission s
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