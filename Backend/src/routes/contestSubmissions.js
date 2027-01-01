// Submission review for admin and company. Each sees only their own contests.
const express = require("express");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");
const { HttpError, query, requireId, handle } = require("../utils/http");
const { refreshContestScore } = require("../utils/judging");

const SELECT = `SELECT s.submission_id, s.student_id, st.name AS student_name, s.problem_id, p.problem_name,
        s.verdict, s.submitted_at, r.ai_score, r.is_flagged, r.is_blocked, r.manual_override`;
const FROM = `FROM submission s
    JOIN student st ON st.student_id = s.student_id
    JOIN problem p ON p.problem_id = s.problem_id
    LEFT JOIN submission_review r ON r.submission_id = s.submission_id`;

module.exports = (role) => {
    const router = express.Router();
    const auth = requireAuth(role);
    const base = "/contests/:id/submissions";

    async function ownContest(req) {
        const isAdmin = role === "Admin";
        const [contest] = await query(
            `SELECT contest_id, contest_name FROM contest WHERE contest_id = ? AND ${
                isAdmin ? "is_job_contest = FALSE AND created_by_company IS NULL" : "created_by_company = ?"
            }`,
            isAdmin ? [requireId(req.params.id)] : [requireId(req.params.id), req.user.id]
        );
        if (!contest) throw new HttpError(404, "Contest not found");
        return contest;
    }

    async function ownSubmission(req, contestId) {
        const [row] = await query(
            `${SELECT}, s.code ${FROM} WHERE s.submission_id = ? AND s.contest_id = ?`,
            [requireId(req.params.sid), contestId]
        );
        if (!row) throw new HttpError(404, "Submission not found");
        return row;
    }

    router.get(base, auth, handle("Submission list error", async (req, res) => {
        const contest = await ownContest(req);
        const submissions = await query(
            `${SELECT} ${FROM} WHERE s.contest_id = ? ORDER BY s.submission_id DESC`,
            [contest.contest_id]
        );
        res.json({ contest, submissions });
    }));

    router.get(`${base}/:sid`, auth, handle("Submission detail error", async (req, res) => {
        const contest = await ownContest(req);
        res.json({ submission: await ownSubmission(req, contest.contest_id) });
    }));

    router.post(`${base}/:sid/block`, auth, handle("Submission block error", async (req, res) => {
        const contest = await ownContest(req);
        const sub = await ownSubmission(req, contest.contest_id);
        const blocked = req.body?.blocked === true;
        const adminId = role === "Admin" ? req.user.id : null;
        await db.query(
            `INSERT INTO submission_review (submission_id, admin_id, is_blocked, manual_override)
             VALUES (?, ?, ?, TRUE)
             ON DUPLICATE KEY UPDATE admin_id = VALUES(admin_id), is_blocked = VALUES(is_blocked),
                 manual_override = TRUE, reviewed_at = NOW()`,
            [sub.submission_id, adminId, blocked]
        );
        await refreshContestScore(contest.contest_id, sub.student_id);
        res.json({ is_blocked: blocked });
    }));

    return router;
};