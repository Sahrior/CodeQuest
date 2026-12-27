// A company's job posts, their applicants and CVs.
// Every query is scoped by company_id = req.user.id, so one company never reaches another's data.
const express = require("express");
const fs = require("fs");
const pool = require("../config/pool");
const requireAuth = require("../middleware/authMiddleware");
const { resolveStoredPath } = require("../utils/uploadHelpers");
const { CV_VISIBLE, finalizeShortlist, finalizeDueJobs } = require("../utils/shortlist");
const { HttpError, query, toNumber, parseId, requireId, handle } = require("../utils/http");

const router = express.Router();
router.use(["/jobs", "/applications"], requireAuth("Company"));

const JOB_TYPES = ["full_time", "part_time", "internship", "contract"];
const JOB_STATUSES = ["draft", "open", "closed"];
const COMPANY_STATUSES = ["shortlisted", "selected", "rejected"];
const MAX_SHORTLIST = 1000;

const JOB_SELECT = `SELECT j.*, c.contest_name, c.start_time AS contest_start, c.end_time AS contest_end,
        CASE WHEN c.contest_id IS NULL THEN NULL WHEN c.status = 'draft' THEN 'draft'
             WHEN NOW() < c.start_time THEN 'upcoming' WHEN NOW() < c.end_time THEN 'live' ELSE 'ended' END AS contest_state,
        (SELECT COUNT(*) FROM job_application ja WHERE ja.job_id = j.job_id) AS applicants,
        (SELECT COUNT(*) FROM job_application ja WHERE ja.job_id = j.job_id AND ${CV_VISIBLE}) AS visible_applicants
    FROM job j LEFT JOIN contest c ON c.contest_id = j.contest_id`;

const formatJob = (row) => ({
    ...row,
    applicants: toNumber(row.applicants),
    visible_applicants: toNumber(row.visible_applicants),
});

async function ownJob(companyId, jobId) {
    const [row] = await query(`${JOB_SELECT} WHERE j.job_id = ? AND j.company_id = ?`, [jobId, companyId]);
    if (!row) throw new HttpError(404, "Job not found");
    return formatJob(row);
}

function readJob(body) {
    const text = (value, label, max) => {
        const clean = typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
        if (clean.length > max) throw new HttpError(400, `${label} is too long (max ${max} characters)`);
        return clean || null;
    };

    const job = {
        job_name: text(body.job_name, "Job title", 200),
        description: text(body.description, "Description", 10000),
        requirements: text(body.requirements, "Requirements", 10000),
        location: text(body.location, "Location", 150),
        salary_range: text(body.salary_range, "Salary", 100),
        job_type: JOB_TYPES.includes(body.job_type) ? body.job_type : "full_time",
        status: JOB_STATUSES.includes(body.status) ? body.status : "draft",
        contest_id: parseId(body.contest_id),
        shortlist_count: null,
        application_deadline: null,
    };

    if (!job.job_name) throw new HttpError(400, "Job title is required");
    if (job.status !== "draft") {
        if (!job.description) throw new HttpError(400, "Describe the job before publishing");
        if (!job.requirements) throw new HttpError(400, "List the requirements before publishing");
    }

    if (body.application_deadline) {
        const deadline = new Date(body.application_deadline);
        if (Number.isNaN(deadline.getTime())) throw new HttpError(400, "Application deadline is not valid");
        job.application_deadline = deadline;
    }

    if (job.contest_id) {
        const count = Number(body.shortlist_count);
        if (!Number.isInteger(count) || count < 1 || count > MAX_SHORTLIST) {
            throw new HttpError(400, `Choose how many CVs to review after the contest (1 to ${MAX_SHORTLIST})`);
        }
        job.shortlist_count = count;
    }

    return job;
}

// Creates (jobId = null) or updates a job inside one transaction.
async function saveJob(companyId, jobId, body) {
    const job = readJob(body);
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        let current = null;
        let applicants = 0;

        if (jobId) {
            [[current]] = await conn.query(
                `SELECT j.*, c.end_time <= NOW() AS contest_ended FROM job j
                 LEFT JOIN contest c ON c.contest_id = j.contest_id
                 WHERE j.job_id = ? AND j.company_id = ? FOR UPDATE`,
                [jobId, companyId]
            );
            if (!current) throw new HttpError(404, "Job not found");

            [[{ applicants }]] = await conn.query("SELECT COUNT(*) AS applicants FROM job_application WHERE job_id = ?", [
                jobId,
            ]);
            applicants = toNumber(applicants);

            // these rules keep the CV limit that applicants were promised
            if (current.contest_ended || current.shortlisted_at) {
                if (job.contest_id !== current.contest_id || job.shortlist_count !== current.shortlist_count) {
                    throw new HttpError(409, "The contest is over, so the contest and CV limit can no longer change");
                }
            }
            if (applicants > 0) {
                if (job.contest_id !== current.contest_id) {
                    throw new HttpError(409, "Students have applied, so the contest cannot be changed");
                }
                if (job.status === "draft") {
                    throw new HttpError(409, "Students have applied. Close the job instead of making it a draft");
                }
            }
        }

        if (job.status === "open") {
            const [[company]] = await conn.query("SELECT is_verified FROM company WHERE company_id = ?", [companyId]);
            if (!company.is_verified) {
                throw new HttpError(403, "Your company must be verified before publishing. You can save a draft meanwhile");
            }

            const deadlineChanged =
                !current ||
                current.status !== "open" ||
                current.application_deadline?.getTime() !== job.application_deadline?.getTime();
            if (deadlineChanged && job.application_deadline && job.application_deadline <= new Date()) {
                throw new HttpError(400, "The application deadline must be in the future");
            }
        }

        if (job.contest_id) {
            const [[contest]] = await conn.query(
                `SELECT status, end_time <= NOW() AS ended FROM contest
                 WHERE contest_id = ? AND created_by_company = ? AND is_job_contest = TRUE FOR UPDATE`,
                [job.contest_id, companyId]
            );
            if (!contest) throw new HttpError(404, "Contest not found");

            const attaching = !current || current.contest_id !== job.contest_id;
            if (attaching && contest.status !== "published") throw new HttpError(400, "Publish the contest before attaching it");
            if (attaching && contest.ended) throw new HttpError(400, "That contest has already ended");
        }

        const fields = [
            job.job_name, job.description, job.requirements, job.location, job.job_type, job.salary_range,
            job.contest_id, job.shortlist_count, job.application_deadline, job.status,
        ];
        let id = jobId;

        if (id) {
            await conn.query(
                `UPDATE job SET job_name = ?, description = ?, requirements = ?, location = ?, job_type = ?,
                        salary_range = ?, contest_id = ?, shortlist_count = ?, application_deadline = ?, status = ?
                 WHERE job_id = ? AND company_id = ?`,
                [...fields, id, companyId]
            );
        } else {
            const [result] = await conn.query(
                `INSERT INTO job (job_name, description, requirements, location, job_type, salary_range,
                        contest_id, shortlist_count, application_deadline, status, company_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [...fields, companyId]
            );
            id = result.insertId;
        }

        await conn.commit();
        return id;
    } catch (err) {
        await conn.rollback().catch(() => {});
        if (err.code === "ER_DUP_ENTRY") throw new HttpError(409, "That contest is already used by another job");
        throw err;
    } finally {
        conn.release();
    }
}

router.get("/jobs", handle("Company jobs error", async (req, res) => {
    await finalizeDueJobs(req.user.id);
    const rows = await query(`${JOB_SELECT} WHERE j.company_id = ? ORDER BY j.created_at DESC, j.job_id DESC`, [req.user.id]);
    res.json({ jobs: rows.map(formatJob) });
}));

// contests this company can attach: published, not over, and free (or already on this job)
router.get("/jobs/contest-options", handle("Contest options error", async (req, res) => {
    const jobId = parseId(req.query.job) || 0;
    const contests = await query(
        `SELECT c.contest_id, c.contest_name, c.start_time, c.end_time FROM contest c
         WHERE c.created_by_company = ? AND c.is_job_contest = TRUE
           AND ((c.status = 'published' AND c.end_time > NOW()
                 AND NOT EXISTS (SELECT 1 FROM job j WHERE j.contest_id = c.contest_id))
                OR c.contest_id IN (SELECT contest_id FROM job WHERE job_id = ? AND company_id = ? AND contest_id IS NOT NULL))
         ORDER BY c.start_time`,
        [req.user.id, jobId, req.user.id]
    );
    res.json({ contests });
}));

router.get("/jobs/:id", handle("Company job error", async (req, res) => {
    res.json({ job: await ownJob(req.user.id, requireId(req.params.id)) });
}));

router.post("/jobs", handle("Create job error", async (req, res) => {
    const id = await saveJob(req.user.id, null, req.body || {});
    res.status(201).json({ job_id: id });
}));

router.put("/jobs/:id", handle("Update job error", async (req, res) => {
    const id = await saveJob(req.user.id, requireId(req.params.id), req.body || {});
    res.json({ job_id: id });
}));

router.delete("/jobs/:id", handle("Delete job error", async (req, res) => {
    const id = requireId(req.params.id);
    await ownJob(req.user.id, id);

    const [result] = await pool.query(
        `DELETE FROM job WHERE job_id = ? AND company_id = ?
         AND NOT EXISTS (SELECT 1 FROM job_application ja WHERE ja.job_id = ?)`,
        [id, req.user.id, id]
    );
    if (result.affectedRows === 0) throw new HttpError(409, "This job has applications. Close it instead");
    res.json({ message: "Job deleted" });
}));

router.get("/jobs/:id/applicants", handle("Applicants error", async (req, res) => {
    const id = requireId(req.params.id);
    await ownJob(req.user.id, id); // ownership first, so another company cannot even trigger ranking
    await finalizeShortlist(id);
    const job = await ownJob(req.user.id, id);

    const applicants = await query(
        `SELECT ja.application_id, ja.status, ja.cv_name, ja.cover_note, ja.applied_at, ja.contest_rank,
                ja.contest_score, s.name, s.email, s.university
         FROM job_application ja
         JOIN job j ON j.job_id = ja.job_id
         JOIN student s ON s.student_id = ja.student_id
         WHERE j.job_id = ? AND j.company_id = ? AND ${CV_VISIBLE}
         ORDER BY ja.contest_rank, ja.applied_at`,
        [id, req.user.id]
    );

    // for a job contest nothing about the applicants is released before ranking
    res.json({ job, released: !job.contest_id || Boolean(job.shortlisted_at), applicants });
}));

router.get("/applications/:id/cv", handle("CV download error", async (req, res) => {
    const [row] = await query(
        `SELECT ja.cv_url, ja.cv_name FROM job_application ja JOIN job j ON j.job_id = ja.job_id
         WHERE ja.application_id = ? AND j.company_id = ? AND ${CV_VISIBLE}`,
        [requireId(req.params.id), req.user.id]
    );

    // the same answer for "not yours" and "not shortlisted", so nothing is revealed
    const file = row && resolveStoredPath(row.cv_url);
    if (!file || !fs.existsSync(file)) throw new HttpError(404, "CV not found");

    res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
    res.download(file, row.cv_name || "cv");
}));

router.patch("/applications/:id", handle("Application status error", async (req, res) => {
    const status = req.body?.status;
    if (!COMPANY_STATUSES.includes(status)) throw new HttpError(400, "Choose shortlisted, selected or rejected");

    const [result] = await pool.query(
        `UPDATE job_application ja JOIN job j ON j.job_id = ja.job_id SET ja.status = ?
         WHERE ja.application_id = ? AND j.company_id = ? AND ${CV_VISIBLE}`,
        [status, requireId(req.params.id), req.user.id]
    );
    if (result.affectedRows === 0) throw new HttpError(404, "Application not found");
    res.json({ status });
}));

module.exports = router;