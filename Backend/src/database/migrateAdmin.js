// Adds everything the admin side needs to an EXISTING codequest database.
// Safe to run more than once.   Usage: npm run migrate-admin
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

async function hasIndex(conn, table, index) {
    const [rows] = await conn.query(
        `SELECT 1 FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
        [DB_NAME, table, index]
    );
    return rows.length > 0;
}

async function addColumn(conn, table, column, definition) {
    if (await hasColumn(conn, table, column)) {
        console.log(`- ${table}.${column} already exists`);
        return false;
    }

    await conn.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    console.log(`+ added ${table}.${column}`);
    return true;
}

async function migrate() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: DB_NAME,
    });

    try {
        // company: pending / approved / rejected (rejected = banned)
        const addedStatus = await addColumn(
            conn,
            "company",
            "verification_status",
            "ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending' AFTER is_verified"
        );
        await addColumn(conn, "company", "rejection_reason", "VARCHAR(500) NULL AFTER verification_status");

        if (addedStatus) {
            const [result] = await conn.query(
                "UPDATE company SET verification_status = 'approved' WHERE is_verified = TRUE"
            );
            console.log(`  ${result.affectedRows} already-verified compan(ies) marked as approved`);
        }

        // post: report counter
        await addColumn(conn, "post", "report", "INT UNSIGNED NOT NULL DEFAULT 0 AFTER verified_at");

        if (!(await hasIndex(conn, "post", "idx_post_report"))) {
            await conn.query("ALTER TABLE post ADD INDEX idx_post_report (report)");
            console.log("+ added index post.idx_post_report");
        }

        // post_report: one row per (post, reporting student)
        await conn.query(`
            CREATE TABLE IF NOT EXISTS post_report (
                post_id INT UNSIGNED NOT NULL,
                student_id INT UNSIGNED NOT NULL,
                reason VARCHAR(50) NOT NULL DEFAULT 'other',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                PRIMARY KEY (post_id, student_id),

                FOREIGN KEY (post_id)
                    REFERENCES post(post_id)
                    ON DELETE CASCADE,

                FOREIGN KEY (student_id)
                    REFERENCES student(student_id)
                    ON DELETE CASCADE
            )
        `);
        console.log("+ post_report table ready");

        console.log("Admin migration finished.");
    } catch (err) {
        console.log("Migration failed:", err);
        process.exitCode = 1;
    } finally {
        await conn.end();
    }
}

migrate();