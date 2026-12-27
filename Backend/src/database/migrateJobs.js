// Adds what job posting and CV shortlisting need to an EXISTING codequest database.
// Safe to run more than once.   Usage: npm run migrate-jobs
require("dotenv").config();
const mysql = require("mysql2/promise");

const DB_NAME = process.env.DB_NAME || "codequest";

async function exists(conn, view, column, table, name) {
    const [rows] = await conn.query(
        `SELECT 1 FROM information_schema.${view} WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND ${column} = ?`,
        [DB_NAME, table, name]
    );
    return rows.length > 0;
}

const COLUMNS = [
    ["job", "requirements", "TEXT NULL AFTER description"],
    ["job", "shortlisted_at", "DATETIME NULL AFTER application_deadline"],
    ["job_application", "cv_name", "VARCHAR(255) NULL AFTER cv_url"],
    ["job_application", "cover_note", "TEXT NULL AFTER cv_name"],
    ["job_application", "contest_score", "INT NULL AFTER cover_note"],
];

async function migrate() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: DB_NAME,
    });

    try {
        for (const [table, column, definition] of COLUMNS) {
            if (await exists(conn, "COLUMNS", "COLUMN_NAME", table, column)) {
                console.log(`- ${table}.${column} already exists`);
                continue;
            }
            await conn.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
            console.log(`+ added ${table}.${column}`);
        }

        if (!(await exists(conn, "STATISTICS", "INDEX_NAME", "job", "uq_job_contest"))) {
            await conn.query("ALTER TABLE job ADD UNIQUE KEY uq_job_contest (contest_id)");
            console.log("+ one contest can now belong to only one job");
        }

        console.log("Job migration finished.");
    } catch (err) {
        console.log("Migration failed:", err);
        process.exitCode = 1;
    } finally {
        await conn.end();
    }
}

migrate();