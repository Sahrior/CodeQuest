// Browsing jobs and applying with a CV. Applying to a job with a contest also registers the student.
const express = require("express");
const fs = require("fs");
const path = require("path");
const pool = require("../config/pool");
const requireAuth = require("../middleware/authMiddleware");
const { PRIVATE_ROOT, CV_TYPES, hasValidSignature, makeUploader, runUpload } = require("../utils/uploadHelpers");
const { finalizeShortlist } = require("../utils/shortlist");
const { HttpError, query, requireId, handle } = require("../utils/http");

const router = express.Router();
router.use("/jobs", requireAuth("Student"));

const CV_MB = 5;
const MAX_NOTE = 2000;

// private folder: never served by express.static
const cvUploader = makeUploader({
    root: PRIVATE_ROOT,
    folder: "job-cvs",
    types: CV_TYPES,
    maxBytes: CV_MB * 1024 * 1024,
    field: "cv",
});

const APPLY_OPEN = `(j.status = 'open' AND co.is_verified = TRUE
    AND (j.application_deadline IS NULL OR j.application_deadline > NOW())
    AND (j.contest_id IS NULL OR (c.status = 'published' AND c.end_time > NOW())))`;

const JOB_SELECT = `SELECT j.job_id, j.job_name, j.description, j.requirements, j.location, j.job_type, j.salary_range,
        j.application_deadline, j.shortlist_count, j.contest_id, j.created_at,
        co.company_name, pr.logo_url, c.contest_name, c.start_time AS contest_start, c.end_time AS contest_end,
        ja.status AS application_status, ja.applied_at, ja.cv_name,
        ${APPLY_OPEN} AS apply_open
    FROM job j
    JOIN company co ON co.company_id = j.company_id
    LEFT JOIN company_profile pr ON pr.company_id = co.company_id
    LEFT JOIN contest c ON c.contest_id = j.contest_id
    LEFT JOIN job_application ja ON ja.job_id = j.job_id AND ja.student_id = ?`;

// open jobs of verified companies, plus anything the student already applied to
const VISIBLE = `(ja.application_id IS NOT NULL OR (j.status <> 'draft' AND co.is_verified = TRUE))`;

const format = (row) => ({ ...row, apply_open: Boolean(row.apply_open), applied: Boolean(row.application_status) });

router.get("/jobs", handle("Student jobs error", async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;

    const rows = await query(
        `${JOB_SELECT}
         WHERE ${VISIBLE} AND (ja.application_id IS NOT NULL OR ${APPLY_OPEN})
           AND (j.job_name LIKE ? OR co.company_name LIKE ? OR IFNULL(j.location, '') LIKE ?)
         ORDER BY j.created_at DESC, j.job_id DESC LIMIT 100`,
        [req.user.id, like, like, like]
    );
    res.json({ jobs: rows.map(({ description, requirements, ...row }) => format(row)) });
}));

async function findJob(studentId, jobId) {
    const [row] = await query(`${JOB_SELECT} WHERE j.job_id = ? AND ${VISIBLE}`, [studentId, jobId]);
    if (!row) throw new HttpError(404, "Job not found");
    return format(row);
}

router.get("/jobs/:id", handle("Student job error", async (req, res) => {
    const id = requireId(req.params.id);
    let job = await findJob(req.user.id, id);

    if (job.applied && job.contest_id && (await finalizeShortlist(id))) job = await findJob(req.user.id, id);
    res.json({ job });
}));

// the browser's name for the file, kept only as a label for the download
const displayName = (file) => {
    const name = Buffer.from(file.originalname, "latin1").toString("utf8");
    const base = path
        .basename(name, path.extname(name))
        .replace(/[\u0000-\u001f\u007f"\\/]/g, "")
        .slice(0, 150)
        .trim();
    return `${base || "cv"}${path.extname(file.filename)}`;
};

async function apply(studentId, jobId, file, note) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        // locks the job so the company cannot change its contest while we register
        const [[job]] = await conn.query(
            `SELECT j.contest_id, ${APPLY_OPEN} AS apply_open FROM job j
             JOIN company co ON co.company_id = j.company_id
             LEFT JOIN contest c ON c.contest_id = j.contest_id
             WHERE j.job_id = ? AND j.status <> 'draft' AND co.is_verified = TRUE FOR UPDATE`,
            [jobId]
        );
        if (!job) throw new HttpError(404, "Job not found");
        if (!job.apply_open) throw new HttpError(409, "Applications for this job are closed");

        await conn.query(
            `INSERT INTO job_application (job_id, student_id, cv_url, cv_name, cover_note, status)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [jobId, studentId, `private/job-cvs/${file.filename}`, displayName(file), note,
                job.contest_id ? "contest_pending" : "applied"]
        );

        if (job.contest_id) {
            await conn.query("INSERT IGNORE INTO contest_participant (contest_id, student_id) VALUES (?, ?)", [
                job.contest_id,
                studentId,
            ]);
        }

        await conn.commit();
        return job.contest_id;
    } catch (err) {
        await conn.rollback().catch(() => {});
        if (err.code === "ER_DUP_ENTRY") throw new HttpError(409, "You have already applied for this job");
        throw err;
    } finally {
        conn.release();
    }
}

router.post("/jobs/:id/apply", runUpload(cvUploader, CV_MB), handle("Apply error", async (req, res) => {
    const file = req.file;
    let saved = false;

    try {
        const jobId = requireId(req.params.id);
        if (!file) throw new HttpError(400, "Attach your CV (PDF, DOC or DOCX)");
        if (!hasValidSignature(file.path, path.extname(file.filename))) {
            throw new HttpError(400, "That file is not a valid PDF or Word document");
        }

        const note = typeof req.body?.cover_note === "string" ? req.body.cover_note.trim() : "";
        if (note.length > MAX_NOTE) throw new HttpError(400, `The note is too long (max ${MAX_NOTE} characters)`);

        const contestId = await apply(req.user.id, jobId, file, note || null);
        saved = true;
        res.status(201).json({ applied: true, contest_id: contestId });
    } finally {
        if (file && !saved) fs.unlink(file.path, () => {});
    }
}));

module.exports = router;