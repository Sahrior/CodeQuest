const express = require("express");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");
const { getLanguages } = require("../utils/engine");
const { judgeSubmission } = require("../utils/judging");

const router = express.Router();
// only guard our own paths, so other routers mounted on /api/student keep their own rules
router.use(["/contests", "/problems", "/submissions"], requireAuth("Student"));

const PAGE_SIZE = 20;
const MAX_CODE_CHARS = 64 * 1024;
const MAX_PENDING = 3;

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

const serverError = (res, label, err) => {
    console.log(`${label}:`, err);
    return res.status(500).json({ message: "Something went wrong on the server" });
};

const labelOf = (index) => String.fromCharCode(65 + index);
const likePattern = (value) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

// upcoming | live | ended (drafts are never visible to students)
const STATE_SQL = `CASE WHEN NOW() < c.start_time THEN 'upcoming' WHEN NOW() < c.end_time THEN 'live' ELSE 'ended' END`;

// published, and job contests only once their job is public (or the student already applied)
const VISIBLE_CONTEST = `c.status = 'published' AND (c.is_job_contest = FALSE OR c.contest_id IN (
    SELECT j.contest_id FROM job j
    JOIN company co ON co.company_id = j.company_id
    LEFT JOIN job_application ja ON ja.job_id = j.job_id AND ja.student_id = ?
    WHERE j.contest_id IS NOT NULL
      AND (ja.application_id IS NOT NULL OR (j.status <> 'draft' AND co.is_verified = TRUE))))`;

// which job (if any) a contest belongs to; one contest belongs to at most one job
const JOB_JOIN = `LEFT JOIN job jb ON jb.contest_id = c.contest_id
             LEFT JOIN company jc ON jc.company_id = jb.company_id`;
const JOB_FIELDS = `jb.job_id, jc.company_name,
                    (jb.status = 'open' AND jc.is_verified = TRUE AND NOW() < c.end_time
                     AND (jb.application_deadline IS NULL OR jb.application_deadline > NOW())) AS applications_open`;

// A problem is open for practice once every contest it belongs to has ended.
const PRACTICE_OK = `NOT EXISTS (
    SELECT 1 FROM contest_problem cpx JOIN contest cx ON cx.contest_id = cpx.contest_id
    WHERE cpx.problem_id = p.problem_id AND (cx.status = 'draft' OR cx.end_time > NOW()))`;

async function getContest(studentId, contestId) {
    const [row] = await query(
        `SELECT c.contest_id, c.contest_name, c.start_time, c.end_time, c.is_rated, c.is_job_contest,
                TIMESTAMPDIFF(MINUTE, c.start_time, c.end_time) AS duration_min, ${STATE_SQL} AS state,
                ${JOB_FIELDS}
         FROM contest c ${JOB_JOIN}
         WHERE c.contest_id = ? AND ${VISIBLE_CONTEST}`,
        [contestId, studentId]
    );
    return row || null;
}

async function isRegistered(studentId, contestId) {
    const rows = await query("SELECT 1 FROM contest_participant WHERE contest_id = ? AND student_id = ?", [
        contestId,
        studentId,
    ]);
    return rows.length > 0;
}

/**
 * Decides how (and whether) this student may open or submit to a problem.
 * practice: the problem's contests have all ended
 * contest:  the contest is live, the student registered and the problem is part of it
 */
async function resolveAccess(studentId, problemId, contestId) {
    const [problem] = await query("SELECT * FROM problem p WHERE p.problem_id = ?", [problemId]);
    if (!problem) return { status: 404, message: "Problem not found" };

    const open = await query(`SELECT 1 FROM problem p WHERE p.problem_id = ? AND ${PRACTICE_OK}`, [problemId]);
    if (open.length > 0) return { problem, mode: "practice", contest: null };

    if (contestId) {
        const contest = await getContest(studentId, contestId);
        const member = contest
            ? await query("SELECT 1 FROM contest_problem WHERE contest_id = ? AND problem_id = ?", [contestId, problemId])
            : [];

        if (contest && contest.state === "live" && member.length > 0 && (await isRegistered(studentId, contestId))) {
            return { problem, mode: "contest", contest };
        }
    }

    return { status: 403, message: "This problem is not available to you yet" };
}

/* ------------------------------------------------------------------ contests */

router.get("/contests", async (req, res) => {
    const studentId = req.user.id;

    try {
        const rows = await query(
            `SELECT c.contest_id, c.contest_name, c.start_time, c.end_time, c.is_rated, c.is_job_contest,
                    TIMESTAMPDIFF(MINUTE, c.start_time, c.end_time) AS duration_min, ${STATE_SQL} AS state,
                    (SELECT COUNT(*) FROM contest_problem cp WHERE cp.contest_id = c.contest_id) AS problem_count,
                    (SELECT COUNT(*) FROM contest_participant pt WHERE pt.contest_id = c.contest_id) AS participants,
                    EXISTS(SELECT 1 FROM contest_participant me WHERE me.contest_id = c.contest_id AND me.student_id = ?) AS registered,
                    (SELECT COUNT(DISTINCT s.problem_id) FROM counted_submission s
                      WHERE s.contest_id = c.contest_id AND s.student_id = ? AND s.verdict = 'accepted') AS my_solved,
                    ${JOB_FIELDS}
             FROM contest c ${JOB_JOIN}
             WHERE ${VISIBLE_CONTEST}
             ORDER BY c.start_time DESC`,
            [studentId, studentId, studentId]
        );

        const items = rows.map((c) => ({
            ...c,
            problem_count: toNumber(c.problem_count),
            participants: toNumber(c.participants),
            my_solved: toNumber(c.my_solved),
            registered: Boolean(c.registered),
            applications_open: Boolean(c.applications_open),
        }));

        res.json({
            live: items.filter((c) => c.state === "live"),
            upcoming: items.filter((c) => c.state === "upcoming").reverse(), // soonest first
            past: items.filter((c) => c.state === "ended").slice(0, 30),
        });
    } catch (err) {
        serverError(res, "Student contests error", err);
    }
});

router.get("/contests/:id", async (req, res) => {
    const studentId = req.user.id;
    const contestId = parseId(req.params.id);
    if (!contestId) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await getContest(studentId, contestId);
        if (!contest) return res.status(404).json({ message: "Contest not found" });

        const [registered, clock, counts] = await Promise.all([
            isRegistered(studentId, contestId),
            query("SELECT NOW() AS now"),
            query(
                `SELECT (SELECT COUNT(*) FROM contest_participant WHERE contest_id = ?) AS participants,
                        (SELECT COUNT(*) FROM contest_problem WHERE contest_id = ?) AS problem_count`,
                [contestId, contestId]
            ),
        ]);

        const canView = contest.state === "ended" || (contest.state === "live" && registered);
        let problems = null;

        if (canView) {
            const rows = await query(
                `SELECT cp.problem_id, cp.points, p.problem_name, p.problem_tag, p.problem_rating,
                        (SELECT COUNT(DISTINCT s.student_id) FROM counted_submission s
                          WHERE s.contest_id = cp.contest_id AND s.problem_id = cp.problem_id AND s.verdict = 'accepted') AS solved_by,
                        EXISTS(SELECT 1 FROM counted_submission s WHERE s.contest_id = cp.contest_id AND s.problem_id = cp.problem_id
                                AND s.student_id = ? AND s.verdict = 'accepted') AS solved,
                        EXISTS(SELECT 1 FROM submission s WHERE s.contest_id = cp.contest_id AND s.problem_id = cp.problem_id
                                AND s.student_id = ?) AS attempted
                 FROM contest_problem cp JOIN problem p ON p.problem_id = cp.problem_id
                 WHERE cp.contest_id = ? ORDER BY cp.problem_order, cp.problem_id`,
                [studentId, studentId, contestId]
            );

            problems = rows.map((p, i) => ({
                label: labelOf(i),
                problem_id: p.problem_id,
                problem_name: p.problem_name,
                points: p.points,
                solved_by: toNumber(p.solved_by),
                status: p.solved ? "solved" : p.attempted ? "attempted" : null,
                // tags and rating would spoil the problem while the contest is running
                tags: contest.state === "ended" ? parseList(p.problem_tag) : [],
                rating: contest.state === "ended" ? p.problem_rating : null,
            }));
        }

        res.json({
            contest: {
                ...contest,
                applications_open: Boolean(contest.applications_open),
                participants: toNumber(counts[0].participants),
                problem_count: toNumber(counts[0].problem_count),
            },
            registered,
            problems,
            server_now: clock[0].now,
        });
    } catch (err) {
        serverError(res, "Student contest error", err);
    }
});

router.post("/contests/:id/register", async (req, res) => {
    const studentId = req.user.id;
    const contestId = parseId(req.params.id);
    if (!contestId) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await getContest(studentId, contestId);
        if (!contest) return res.status(404).json({ message: "Contest not found" });
        if (contest.state === "ended") return res.status(409).json({ message: "This contest has already ended" });
        // job contests are joined only by applying to the job with a CV
        if (contest.is_job_contest) {
            return res.status(409).json({ message: "Apply to the job to register for this contest", job_id: contest.job_id });
        }

        await db.query("INSERT IGNORE INTO contest_participant (contest_id, student_id) VALUES (?, ?)", [
            contestId,
            studentId,
        ]);
        res.json({ registered: true });
    } catch (err) {
        serverError(res, "Student contest register error", err);
    }
});

router.get("/contests/:id/standings", async (req, res) => {
    const studentId = req.user.id;
    const contestId = parseId(req.params.id);
    if (!contestId) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await getContest(studentId, contestId);
        if (!contest) return res.status(404).json({ message: "Contest not found" });
        if (contest.state === "upcoming") return res.json({ standings: [], me: null });
        // who entered a job contest shows who applied, so only applicants see it
        if (contest.is_job_contest && !(await isRegistered(studentId, contestId))) {
            return res.json({ standings: [], me: null, restricted: true });
        }

        const [people, firstSolves] = await Promise.all([
            query(
                `SELECT cp.student_id, s.name, s.profile_pic_url, cp.total_score
                 FROM contest_participant cp JOIN student s ON s.student_id = cp.student_id
                 WHERE cp.contest_id = ?`,
                [contestId]
            ),
            query(
                `SELECT student_id, problem_id, MIN(submitted_at) AS solved_at
                 FROM counted_submission WHERE contest_id = ? AND verdict = 'accepted'
                 GROUP BY student_id, problem_id`,
                [contestId]
            ),
        ]);

        const stats = new Map();
        for (const row of firstSolves) {
            const entry = stats.get(row.student_id) || { solved: 0, last: 0 };
            entry.solved += 1;
            entry.last = Math.max(entry.last, new Date(row.solved_at).getTime());
            stats.set(row.student_id, entry);
        }

        const start = new Date(contest.start_time).getTime();
        const ranked = people
            .map((p) => {
                const s = stats.get(p.student_id) || { solved: 0, last: 0 };
                return {
                    student_id: p.student_id,
                    name: p.name,
                    profile_pic_url: p.profile_pic_url,
                    score: p.total_score,
                    solved: s.solved,
                    last_solve_min: s.last ? Math.max(0, Math.round((s.last - start) / 60000)) : null,
                    _last: s.last || Infinity,
                };
            })
            // higher score first, then whoever reached that score earlier
            .sort((a, b) => b.score - a.score || a._last - b._last || a.name.localeCompare(b.name))
            .map(({ _last, ...rest }, i) => ({ ...rest, rank: i + 1 }));

        res.json({ standings: ranked.slice(0, 100), me: ranked.find((r) => r.student_id === studentId) || null });
    } catch (err) {
        serverError(res, "Student standings error", err);
    }
});

router.get("/contests/:id/my-submissions", async (req, res) => {
    const studentId = req.user.id;
    const contestId = parseId(req.params.id);
    if (!contestId) return res.status(400).json({ message: "Invalid contest id" });

    try {
        const contest = await getContest(studentId, contestId);
        if (!contest) return res.status(404).json({ message: "Contest not found" });

        const rows = await query(
            `SELECT s.submission_id, s.problem_id, p.problem_name, s.language, s.verdict, s.runtime_ms,
                    (SELECT ai_score FROM submission_review r WHERE r.submission_id = s.submission_id) AS ai_score,
                    (SELECT is_blocked FROM submission_review r WHERE r.submission_id = s.submission_id) AS is_blocked, s.memory_kb, s.failed_test, s.submitted_at
             FROM submission s JOIN problem p ON p.problem_id = s.problem_id
             WHERE s.contest_id = ? AND s.student_id = ?
             ORDER BY s.submission_id DESC LIMIT 100`,
            [contestId, studentId]
        );
        const order = await query(
            "SELECT problem_id FROM contest_problem WHERE contest_id = ? ORDER BY problem_order, problem_id",
            [contestId]
        );
        const labels = new Map(order.map((r, i) => [r.problem_id, labelOf(i)]));

        res.json({ submissions: rows.map((r) => ({ ...r, label: labels.get(r.problem_id) || "?" })) });
    } catch (err) {
        serverError(res, "Student contest submissions error", err);
    }
});

/* ------------------------------------------------------------------ practice */

router.get("/problems", async (req, res) => {
    const studentId = req.user.id;
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const tag = typeof req.query.tag === "string" ? req.query.tag.trim().toLowerCase().slice(0, 30) : "";
    const status = ["solved", "unsolved"].includes(req.query.status) ? req.query.status : "all";
    const page = Math.max(parseId(req.query.page) || 1, 1);

    const where = [PRACTICE_OK];
    const params = [];

    if (search) {
        where.push("p.problem_name LIKE ?");
        params.push(likePattern(search));
    }
    if (tag) {
        where.push("p.problem_tag LIKE ?");
        params.push(`%"${tag.replace(/[\\%_"]/g, "")}"%`);
    }
    if (status === "solved") where.push("p.problem_id IN (SELECT problem_id FROM student_solved_problem WHERE student_id = ?)");
    if (status === "unsolved") where.push("p.problem_id NOT IN (SELECT problem_id FROM student_solved_problem WHERE student_id = ?)");
    if (status !== "all") params.push(studentId);

    const filter = where.join(" AND ");

    try {
        const [countRows, rows, tagRows] = await Promise.all([
            query(`SELECT COUNT(*) AS total FROM problem p WHERE ${filter}`, params),
            query(
                `SELECT p.problem_id, p.problem_name, p.problem_rating, p.problem_tag,
                        (SELECT COUNT(DISTINCT s.student_id) FROM submission s
                          WHERE s.problem_id = p.problem_id AND s.verdict = 'accepted') AS solved_by,
                        EXISTS(SELECT 1 FROM submission s WHERE s.problem_id = p.problem_id AND s.student_id = ? AND s.verdict = 'accepted') AS solved,
                        EXISTS(SELECT 1 FROM submission s WHERE s.problem_id = p.problem_id AND s.student_id = ?) AS attempted,
                        (SELECT c.contest_name FROM contest_problem cp JOIN contest c ON c.contest_id = cp.contest_id
                          WHERE cp.problem_id = p.problem_id ORDER BY c.end_time DESC LIMIT 1) AS contest_name
                 FROM problem p
                 WHERE ${filter}
                 ORDER BY p.problem_rating ASC, p.problem_id ASC
                 LIMIT ? OFFSET ?`,
                [studentId, studentId, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE]
            ),
            query(`SELECT p.problem_tag FROM problem p WHERE ${PRACTICE_OK} AND p.problem_tag IS NOT NULL`),
        ]);

        const tags = [...new Set(tagRows.flatMap((r) => parseList(r.problem_tag)))].sort();

        res.json({
            page,
            page_size: PAGE_SIZE,
            total: toNumber(countRows[0].total),
            tags,
            problems: rows.map((p) => ({
                problem_id: p.problem_id,
                problem_name: p.problem_name,
                rating: p.problem_rating,
                tags: parseList(p.problem_tag),
                solved_by: toNumber(p.solved_by),
                status: p.solved ? "solved" : p.attempted ? "attempted" : null,
                contest_name: p.contest_name,
            })),
        });
    } catch (err) {
        serverError(res, "Student problems error", err);
    }
});

router.get("/problems/:id", async (req, res) => {
    const studentId = req.user.id;
    const problemId = parseId(req.params.id);
    const contestId = parseId(req.query.contest);
    if (!problemId) return res.status(400).json({ message: "Invalid problem id" });

    try {
        const access = await resolveAccess(studentId, problemId, contestId);
        if (access.status) return res.status(access.status).json({ message: access.message });

        const { problem, mode, contest } = access;
        const samples = await query(
            `SELECT input_data, expected_output, explanation FROM test_case
             WHERE problem_id = ? AND is_sample = TRUE ORDER BY test_case_id`,
            [problemId]
        );

        let label = null;
        if (contest) {
            const order = await query(
                "SELECT problem_id FROM contest_problem WHERE contest_id = ? ORDER BY problem_order, problem_id",
                [contest.contest_id]
            );
            label = labelOf(Math.max(order.findIndex((r) => r.problem_id === problemId), 0));
        }

        const practice = mode === "practice";

        res.json({
            mode,
            contest: contest
                ? { contest_id: contest.contest_id, contest_name: contest.contest_name, end_time: contest.end_time }
                : null,
            problem: {
                problem_id: problem.problem_id,
                label,
                problem_name: problem.problem_name,
                statement: problem.statement,
                input_format: problem.input_format,
                output_format: problem.output_format,
                constraints_text: problem.constraints_text,
                time_limit_ms: problem.time_limit_ms,
                memory_limit_mb: problem.memory_limit_mb,
                rating: practice ? problem.problem_rating : null,
                tags: practice ? parseList(problem.problem_tag) : [],
                editorial: practice ? problem.editorial : null,
                samples: samples.map((s) => ({
                    input: s.input_data,
                    output: s.expected_output,
                    explanation: s.explanation,
                })),
            },
            languages: Object.entries(getLanguages()).map(([key, lang]) => ({ key, label: lang.label })),
        });
    } catch (err) {
        serverError(res, "Student problem error", err);
    }
});

/* --------------------------------------------------------------- submissions */

router.post("/submissions", async (req, res) => {
    const studentId = req.user.id;
    const problemId = parseId(req.body.problem_id);
    const contestId = parseId(req.body.contest_id);
    const language = req.body.language;
    const code = typeof req.body.code === "string" ? req.body.code : "";

    if (!problemId) return res.status(400).json({ message: "Invalid problem id" });
    if (!getLanguages()[language]) return res.status(400).json({ message: "Unsupported language" });
    if (!code.trim()) return res.status(400).json({ message: "Write some code before submitting" });
    if (code.length > MAX_CODE_CHARS) return res.status(400).json({ message: "Your code is too long (max 64 KB)" });

    try {
        const access = await resolveAccess(studentId, problemId, contestId);
        if (access.status) return res.status(access.status).json({ message: access.message });

        const [{ pending }] = await query(
            "SELECT COUNT(*) AS pending FROM submission WHERE student_id = ? AND verdict = 'pending'",
            [studentId]
        );
        if (toNumber(pending) >= MAX_PENDING) {
            return res.status(429).json({ message: "Please wait for your earlier submissions to finish" });
        }

        const [result] = await db.query(
            "INSERT INTO submission (problem_id, student_id, contest_id, language, code) VALUES (?, ?, ?, ?, ?)",
            [problemId, studentId, access.mode === "contest" ? access.contest.contest_id : null, language, code]
        );

        // judge in the background, the browser polls GET /submissions/:id
        setImmediate(() => judgeSubmission(result.insertId));

        res.status(201).json({ submission_id: result.insertId, verdict: "pending" });
    } catch (err) {
        serverError(res, "Student submit error", err);
    }
});

router.get("/submissions/:id", async (req, res) => {
    const submissionId = parseId(req.params.id);
    if (!submissionId) return res.status(400).json({ message: "Invalid submission id" });

    try {
        const [row] = await query(
            `SELECT submission_id, problem_id, contest_id, language, code, verdict, runtime_ms, memory_kb,
                    (SELECT ai_score FROM submission_review r WHERE r.submission_id = submission.submission_id) AS ai_score,
                    (SELECT is_blocked FROM submission_review r WHERE r.submission_id = submission.submission_id) AS is_blocked, failed_test, passed_tests, total_tests, judge_message, submitted_at
             FROM submission WHERE submission_id = ? AND student_id = ?`,
            [submissionId, req.user.id]
        );

        if (!row) return res.status(404).json({ message: "Submission not found" });
        res.json({ submission: row });
    } catch (err) {
        serverError(res, "Student submission error", err);
    }
});

router.get("/problems/:id/submissions", async (req, res) => {
    const problemId = parseId(req.params.id);
    if (!problemId) return res.status(400).json({ message: "Invalid problem id" });

    try {
        const rows = await query(
            `SELECT submission_id, (SELECT ai_score FROM submission_review r WHERE r.submission_id = submission.submission_id) AS ai_score,
                    (SELECT is_blocked FROM submission_review r WHERE r.submission_id = submission.submission_id) AS is_blocked, language, verdict, runtime_ms, memory_kb, failed_test, submitted_at
             FROM submission WHERE problem_id = ? AND student_id = ?
             ORDER BY submission_id DESC LIMIT 20`,
            [problemId, req.user.id]
        );
        res.json({ submissions: rows });
    } catch (err) {
        serverError(res, "Student problem submissions error", err);
    }
});

module.exports = router;