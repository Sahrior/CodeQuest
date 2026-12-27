// Validation and saving for a contest with its problems and test cases.
// Shared by the admin routes and the company routes.
const db = require("../config/db").promise();
const pool = require("../config/pool");

const MAX_PROBLEMS = 26; // A..Z
const MAX_TESTCASES = 100;

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);
const labelOf = (index) => String.fromCharCode(65 + index);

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

// owner: { adminId } for a regular contest, { companyId } for a job contest
async function saveContest(owner, contestId, data, publish) {
    const adminId = owner.adminId || null;
    const companyId = owner.companyId || null;
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const status = publish ? "published" : "draft";
        const end = new Date(data.start.getTime() + data.duration * 60000);
        let id = contestId;

        if (!id) {
            const [result] = await conn.query(
                `INSERT INTO contest (contest_name, is_job_contest, start_time, end_time, is_rated,
                        created_by_admin, created_by_company, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [data.name, Boolean(companyId), data.start, end, data.is_rated, adminId, companyId, status]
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

// Every problem and test case of a contest, shaped for the edit form.
async function loadProblems(contestId) {
    const problems = await query(
        `SELECT p.*, cp.points, cp.problem_order
         FROM contest_problem cp JOIN problem p ON p.problem_id = cp.problem_id
         WHERE cp.contest_id = ? ORDER BY cp.problem_order, p.problem_id`,
        [contestId]
    );

    const ids = problems.map((p) => p.problem_id);
    const tests = ids.length
        ? await query(
              `SELECT test_case_id, problem_id, input_data, expected_output, is_sample, explanation
               FROM test_case WHERE problem_id IN (?) ORDER BY is_sample DESC, test_case_id`,
              [ids]
          )
        : [];

    return problems.map((p) => ({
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
    }));
}

module.exports = { HttpError, labelOf, clean, saveContest, loadProblems };