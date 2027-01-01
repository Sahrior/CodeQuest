// Adds AI blocking and scores existing contest submissions. Safe to re-run. Usage: npm run migrate-ai
require("dotenv").config();
const db = require("../config/db").promise();
const { checkSubmission } = require("../ai/aiDetector");
const { refreshContestScore } = require("../utils/judging");

(async () => {
    try {
        for (const column of ["is_blocked", "manual_override"]) {
            await db.query(`ALTER TABLE submission_review ADD COLUMN ${column} BOOLEAN NOT NULL DEFAULT FALSE`)
                .catch((err) => { if (err.code !== "ER_DUP_FIELDNAME") throw err; });
        }
        // every submission that is allowed to count
        await db.query(`CREATE OR REPLACE VIEW counted_submission AS
            SELECT s.* FROM submission s WHERE NOT EXISTS
            (SELECT 1 FROM submission_review r WHERE r.submission_id = s.submission_id AND r.is_blocked)`);

        const [rows] = await db.query("SELECT submission_id FROM submission WHERE contest_id IS NOT NULL");
        for (const row of rows) await checkSubmission(row.submission_id);

        const [people] = await db.query("SELECT contest_id, student_id FROM contest_participant");
        for (const p of people) await refreshContestScore(p.contest_id, p.student_id);
        console.log(`Done. Checked ${rows.length} contest submissions.`);
    } catch (err) {
        console.log("AI migration failed:", err);
        process.exitCode = 1;
    } finally {
        await db.end();
    }
})();