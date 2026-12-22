// Adds the columns the contest / problem / judge system needs to an EXISTING codequest database.
// Safe to run more than once.   Usage: npm run migrate-contests
require("dotenv").config();
const mysql = require("mysql2/promise");

const DB_NAME = process.env.DB_NAME || "codequest";

async function hasColumn(conn, table, column) {
    const [rows] = await conn.query(
        `SELECT 1 FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [DB_NAME, table, column]
    );
    return rows.length > 0;
}

async function addColumn(conn, table, column, definition) {
    if (await hasColumn(conn, table, column)) {
        console.log(`- ${table}.${column} already exists`);
        return;
    }
    await conn.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    console.log(`+ added ${table}.${column}`);
}

async function hasIndex(conn, table, index) {
    const [rows] = await conn.query(
        `SELECT 1 FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
        [DB_NAME, table, index]
    );
    return rows.length > 0;
}

async function migrate() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: DB_NAME,
    });

    try {
        // contest: draft / published (old rows stay published)
        await addColumn(conn, "contest", "status", "ENUM('draft', 'published') NOT NULL DEFAULT 'published' AFTER is_rated");

        // contest_problem: A, B, C ... order
        await addColumn(conn, "contest_problem", "problem_order", "TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER points");

        // test_case: optional explanation shown under a sample (Codeforces "Note")
        await addColumn(conn, "test_case", "explanation", "TEXT NULL AFTER is_sample");

        // submission: judge details
        await addColumn(conn, "submission", "failed_test", "INT UNSIGNED NULL AFTER memory_kb");
        await addColumn(conn, "submission", "passed_tests", "INT UNSIGNED NOT NULL DEFAULT 0 AFTER failed_test");
        await addColumn(conn, "submission", "total_tests", "INT UNSIGNED NOT NULL DEFAULT 0 AFTER passed_tests");
        await addColumn(conn, "submission", "judge_message", "TEXT NULL AFTER total_tests");

        // submission.verdict: add internal_error (Judge0 down / misconfigured)
        const [[col]] = await conn.query(
            `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'submission' AND COLUMN_NAME = 'verdict'`,
            [DB_NAME]
        );
        if (col && !col.type.includes("internal_error")) {
            await conn.query(
                `ALTER TABLE submission MODIFY verdict
                 ENUM('pending','accepted','wrong_answer','time_limit','memory_limit','runtime_error','compile_error','internal_error')
                 NOT NULL DEFAULT 'pending'`
            );
            console.log("+ submission.verdict now allows internal_error");
        } else {
            console.log("- submission.verdict already allows internal_error");
        }

        if (!(await hasIndex(conn, "contest", "idx_contest_time"))) {
            await conn.query("ALTER TABLE contest ADD INDEX idx_contest_time (status, start_time, end_time)");
            console.log("+ added index contest.idx_contest_time");
        }

        console.log("Contest migration finished.");
    } catch (err) {
        console.log("Migration failed:", err);
        process.exitCode = 1;
    } finally {
        await conn.end();
    }
}

migrate();