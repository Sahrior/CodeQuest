// Company hiring contests. Same validation, storage and judging as admin contests.
const express = require("express");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");
const { clean, saveContest, loadProblems } = require("../utils/contestStore");
const { HttpError, query, toNumber, requireId, handle } = require("../utils/http");

const router = express.Router();
router.use("/contests", requireAuth("Company"));

const STATE_SQL = `CASE WHEN c.status = 'draft' THEN 'draft' WHEN NOW() < c.start_time THEN 'upcoming'
    WHEN NOW() < c.end_time THEN 'live' ELSE 'ended' END`;

const CONTEST_SELECT = `SELECT c.contest_id, c.contest_name, c.start_time, c.end_time, c.is_rated, ${STATE_SQL} AS state,
        TIMESTAMPDIFF(MINUTE, c.start_time, c.end_time) AS duration_min,
        (SELECT COUNT(*) FROM contest_problem cp WHERE cp.contest_id = c.contest_id) AS problem_count,
        (SELECT COUNT(*) FROM contest_participant pt WHERE pt.contest_id = c.contest_id) AS participants,
        j.job_id, j.job_name, j.status AS job_status
    FROM contest c LEFT JOIN job j ON j.contest_id = c.contest_id`;

const format = (row) => ({
    ...row,
    problem_count: toNumber(row.problem_count),
    participants: toNumber(row.participants),
    editable: row.state === "draft" || row.state === "upcoming",
});

async function ownContest(companyId, contestId) {
    const [row] = await query(
        `${CONTEST_SELECT} WHERE c.contest_id = ? AND c.created_by_company = ? AND c.is_job_contest = TRUE`,
        [contestId, companyId]
    );
    if (!row) throw new HttpError(404, "Contest not found");
    return format(row);
}

function readContest(body) {
    const publish = body.publish === true;
    const { errors, data } = clean(body, publish);
    if (errors.length > 0) throw new HttpError(400, errors[0]);
    data.is_rated = false; // hiring contests never change a student's rating
    return { publish, data };
}

router.get("/contests", handle("Company contests error", async (req, res) => {
    const rows = await query(
        `${CONTEST_SELECT} WHERE c.created_by_company = ? AND c.is_job_contest = TRUE ORDER BY c.start_time DESC`,
        [req.user.id]
    );
    res.json({ contests: rows.map(format) });
}));

router.get("/contests/:id", handle("Company contest load error", async (req, res) => {
    const contest = await ownContest(req.user.id, requireId(req.params.id));
    res.json({ contest, problems: await loadProblems(contest.contest_id) });
}));

router.post("/contests", handle("Company contest create error", async (req, res) => {
    const { publish, data } = readContest(req.body || {});
    const id = await saveContest({ companyId: req.user.id }, null, data, publish);
    res.status(201).json({ contest_id: id });
}));

router.put("/contests/:id", handle("Company contest update error", async (req, res) => {
    const contest = await ownContest(req.user.id, requireId(req.params.id));
    if (!contest.editable) throw new HttpError(409, "A live or finished contest can no longer be edited");

    const { publish, data } = readContest(req.body || {});
    if (!publish && contest.job_id && contest.job_status !== "draft") {
        throw new HttpError(409, "A published job uses this contest, so it cannot go back to draft");
    }

    await saveContest({ companyId: req.user.id }, contest.contest_id, data, publish);
    res.json({ contest_id: contest.contest_id });
}));

router.delete("/contests/:id", handle("Company contest delete error", async (req, res) => {
    const contest = await ownContest(req.user.id, requireId(req.params.id));
    if (!contest.editable) throw new HttpError(409, "Only drafts and upcoming contests can be deleted");
    if (contest.job_id) throw new HttpError(409, "A job post uses this contest. Remove it from the job first");

    const linked = await query("SELECT problem_id FROM contest_problem WHERE contest_id = ?", [contest.contest_id]);
    await db.query("DELETE FROM contest WHERE contest_id = ?", [contest.contest_id]);

    if (linked.length > 0) {
        await db.query(
            `DELETE FROM problem WHERE problem_id IN (?)
             AND NOT EXISTS (SELECT 1 FROM contest_problem cp WHERE cp.problem_id = problem.problem_id)`,
            [linked.map((r) => r.problem_id)]
        );
    }
    res.json({ message: "Contest deleted" });
}));

module.exports = router;