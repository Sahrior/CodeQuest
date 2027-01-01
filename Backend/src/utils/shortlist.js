// Ranks the applicants of a job once its contest is over. The result is stored on
// job_application and decides which CVs the company can open.
const db = require("../config/db").promise();
const pool = require("../config/pool");

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);

// SQL condition (job j, job_application ja): may the company see this applicant and their CV?
const CV_VISIBLE = `(j.contest_id IS NULL OR (j.shortlisted_at IS NOT NULL
    AND ja.contest_rank IS NOT NULL AND ja.contest_rank <= j.shortlist_count))`;

/**
 * Eligible = applicants who submitted at least one solution in the contest.
 * Order: higher score, then whoever reached it first (as in the standings), then who applied first.
 */
function rankApplicants(applications, participants, solves) {
    const stats = new Map();
    for (const row of solves) {
        const entry = stats.get(row.student_id) || { score: 0, last: 0 };
        entry.score += Number(row.points);
        entry.last = Math.max(entry.last, new Date(row.solved_at).getTime());
        stats.set(row.student_id, entry);
    }

    return applications
        .filter((a) => participants.has(a.student_id))
        .map((a) => ({ ...a, ...(stats.get(a.student_id) || { score: 0, last: 0 }) }))
        .sort(
            (a, b) =>
                b.score - a.score ||
                a.last - b.last ||
                new Date(a.applied_at) - new Date(b.applied_at) ||
                a.application_id - b.application_id
        )
        .map((a, index) => ({ application_id: a.application_id, score: a.score, rank: index + 1 }));
}

// Does nothing unless the contest is over, fully judged and not yet ranked. Safe to call often.
async function finalizeShortlist(jobId) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        // the row lock stops two requests from ranking the same job at once
        const [[job]] = await conn.query(
            `SELECT j.job_id, j.contest_id, j.shortlist_count, j.shortlisted_at, c.end_time <= NOW() AS ended
             FROM job j JOIN contest c ON c.contest_id = j.contest_id
             WHERE j.job_id = ? FOR UPDATE`,
            [jobId]
        );

        let waiting = !job || job.shortlisted_at || !job.ended;

        if (!waiting) {
            // same one day window as resumePending() in judging.js
            const [[{ pending }]] = await conn.query(
                `SELECT COUNT(*) AS pending FROM submission
                 WHERE contest_id = ? AND verdict = 'pending' AND submitted_at > NOW() - INTERVAL 1 DAY`,
                [job.contest_id]
            );
            waiting = Number(pending) > 0;
        }

        if (waiting) {
            await conn.rollback();
            return false;
        }

        const [applications] = await conn.query(
            "SELECT application_id, student_id, applied_at FROM job_application WHERE job_id = ?",
            [jobId]
        );
        const [submitted] = await conn.query("SELECT DISTINCT student_id FROM submission WHERE contest_id = ?", [
            job.contest_id,
        ]);
        const [solves] = await conn.query(
            `SELECT s.student_id, s.problem_id, cp.points, MIN(s.submitted_at) AS solved_at
             FROM counted_submission s
             JOIN contest_problem cp ON cp.contest_id = s.contest_id AND cp.problem_id = s.problem_id
             WHERE s.contest_id = ? AND s.verdict = 'accepted'
             GROUP BY s.student_id, s.problem_id, cp.points`,
            [job.contest_id]
        );

        const ranked = rankApplicants(applications, new Set(submitted.map((r) => r.student_id)), solves);

        // everyone starts as "did not take part", the ranked ones are then updated
        await conn.query(
            "UPDATE job_application SET status = 'rejected', contest_rank = NULL, contest_score = NULL WHERE job_id = ?",
            [jobId]
        );
        for (const r of ranked) {
            await conn.query(
                "UPDATE job_application SET status = ?, contest_rank = ?, contest_score = ? WHERE application_id = ?",
                [r.rank <= job.shortlist_count ? "shortlisted" : "contest_completed", r.rank, r.score, r.application_id]
            );
        }
        await conn.query("UPDATE job SET shortlisted_at = NOW() WHERE job_id = ?", [jobId]);

        await conn.commit();
        return true;
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
}

// Ranks every finished job contest, optionally only those of one company.
async function finalizeDueJobs(companyId = null) {
    const rows = await query(
        `SELECT j.job_id FROM job j JOIN contest c ON c.contest_id = j.contest_id
         WHERE j.shortlisted_at IS NULL AND c.status = 'published' AND c.end_time <= NOW()
           AND (? IS NULL OR j.company_id = ?)`,
        [companyId, companyId]
    );
    for (const row of rows) await finalizeShortlist(row.job_id);
}

function startShortlisting(intervalMs = 60000) {
    const run = () => finalizeDueJobs().catch((err) => console.log("Shortlisting failed:", err.message));
    run();
    setInterval(run, intervalMs).unref();
}

module.exports = { CV_VISIBLE, rankApplicants, finalizeShortlist, finalizeDueJobs, startShortlisting };