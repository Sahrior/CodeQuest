const db = require("../config/db").promise();
const { getLanguages, runBatch, sameOutput } = require("./engine");
const { checkSubmission } = require("../ai/aiDetector");

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);
const clip = (text, max) => {
    const value = String(text ?? "");
    return value.length > max ? `${value.slice(0, max)}\n... (cut)` : value;
};

function verdictOf(result, test, memoryLimitKb) {
    switch (result.status_id) {
        case 3:
            return sameOutput(result.stdout, test.expected_output) ? "accepted" : "wrong_answer";
        case 5:
            return "time_limit";
        case 6:
            return "compile_error";
        case 13:
            throw new Error(`Judge0 internal error: ${result.message || "unknown"}`);
        default:
            // 4 and 7-12, 14. Judge0 has no separate "memory limit" status: it kills the
            // process, so a run that ended near the limit is reported as such.
            return result.memory_kb >= memoryLimitKb * 0.95 ? "memory_limit" : "runtime_error";
    }
}

function detailsOf(verdict, result, test) {
    if (verdict === "compile_error") return clip(result.compile_output || result.message, 2000);
    if (verdict === "runtime_error") return clip(result.stderr || result.message || result.status, 1000);

    // Only sample tests may be shown, hidden tests stay hidden.
    if (verdict === "wrong_answer" && test.is_sample) {
        return [
            "Input:", clip(test.input_data, 400),
            "Expected:", clip(test.expected_output, 400),
            "Your output:", clip(result.stdout, 400),
        ].join("\n");
    }

    return null;
}

async function refreshContestScore(contestId, studentId) {
    await db.query(
        `UPDATE contest_participant
         SET total_score = (
             SELECT COALESCE(SUM(cp.points), 0)
             FROM contest_problem cp
             WHERE cp.contest_id = ?
               AND cp.problem_id IN (
                   SELECT DISTINCT s.problem_id FROM counted_submission s
                   WHERE s.contest_id = ? AND s.student_id = ? AND s.verdict = 'accepted'
               )
         )
         WHERE contest_id = ? AND student_id = ?`,
        [contestId, contestId, studentId, contestId, studentId]
    );
}

async function judge(submissionId) {
    const [sub] = await query(
        `SELECT s.*, p.time_limit_ms, p.memory_limit_mb
         FROM submission s JOIN problem p ON p.problem_id = s.problem_id
         WHERE s.submission_id = ?`,
        [submissionId]
    );
    if (!sub) return;

    const language = getLanguages()[sub.language];
    if (!language) throw new Error(`Unsupported language: ${sub.language}`);

    // Samples first, like Codeforces (test 1, 2 are the examples).
    const tests = await query(
        `SELECT test_case_id, input_data, expected_output, is_sample
         FROM test_case WHERE problem_id = ?
         ORDER BY is_sample DESC, test_case_id ASC`,
        [sub.problem_id]
    );
    if (tests.length === 0) throw new Error("This problem has no test cases yet");

    const memoryLimitKb = sub.memory_limit_mb * 1024;
    const results = await runBatch(
        tests.map((test) => ({
            sourceCode: sub.code,
            languageId: language.id,
            stdin: test.input_data,
            timeLimitMs: sub.time_limit_ms,
            memoryLimitKb,
        }))
    );

    let verdict = "accepted";
    let failedTest = null;
    let passed = 0;
    let message = null;
    let maxTime = 0;
    let maxMemory = 0;

    for (let i = 0; i < tests.length; i++) {
        const result = results[i];
        maxTime = Math.max(maxTime, result.time_ms);
        maxMemory = Math.max(maxMemory, result.memory_kb);

        const v = verdictOf(result, tests[i], memoryLimitKb);

        if (v !== "accepted") {
            verdict = v;
            failedTest = v === "compile_error" ? null : i + 1;
            message = detailsOf(v, result, tests[i]);
            break;
        }

        passed++;
    }

    await db.query(
        `UPDATE submission
         SET verdict = ?, runtime_ms = ?, memory_kb = ?, failed_test = ?,
             passed_tests = ?, total_tests = ?, judge_message = ?
         WHERE submission_id = ?`,
        [verdict, maxTime, maxMemory, failedTest, passed, tests.length, message, submissionId]
    );

    if (sub.contest_id && verdict === "accepted") {
        await refreshContestScore(sub.contest_id, sub.student_id);
    }
}

async function judgeSubmission(submissionId) {
    // AI check runs first, so a blocked solution never reaches the scoreboard
    await checkSubmission(submissionId).catch((err) => console.log("AI check failed:", err.message));
    try {
        await judge(submissionId);
    } catch (err) {
        console.log(`Judging submission ${submissionId} failed:`, err.message);
        await db
            .query("UPDATE submission SET verdict = 'internal_error', judge_message = ? WHERE submission_id = ?", [
                clip(err.message, 500),
                submissionId,
            ])
            .catch(() => {});
    }
}

// After a server restart, anything still "pending" was never finished: judge it again.
async function resumePending() {
    try {
        const rows = await query(
            "SELECT submission_id FROM submission WHERE verdict = 'pending' AND submitted_at > NOW() - INTERVAL 1 DAY ORDER BY submission_id"
        );

        for (const row of rows) await judgeSubmission(row.submission_id);
    } catch (err) {
        console.log("Could not resume pending submissions:", err.message);
    }
}

module.exports = { judgeSubmission, resumePending, refreshContestScore };