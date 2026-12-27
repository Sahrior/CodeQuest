const express = require("express");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");
const {
    PUBLIC_ROOT,
    PRIVATE_ROOT,
    IMAGE_TYPES,
    DOCUMENT_TYPES,
    hasValidSignature,
    makeUploader,
    runUpload,
    deleteStoredFile,
} = require("../utils/uploadHelpers");
const { PROFILE_SELECT, formatProfile, completenessOf, validateProfile } = require("../utils/companyProfile");
const { CV_VISIBLE } = require("../utils/shortlist");

const router = express.Router();

const LOGO_MB = 2;
const DOCUMENT_MB = 10;

const logoUploader = makeUploader({
    root: PUBLIC_ROOT,
    folder: "company-logos",
    types: IMAGE_TYPES,
    maxBytes: LOGO_MB * 1024 * 1024,
    field: "file",
});

const documentUploader = makeUploader({
    root: PRIVATE_ROOT,
    folder: "company-documents",
    types: DOCUMENT_TYPES,
    maxBytes: DOCUMENT_MB * 1024 * 1024,
    field: "file",
});

const JOB_TYPE_LABELS = {
    full_time: "Full-time",
    part_time: "Part-time",
    internship: "Internship",
    contract: "Contract",
};

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);

const toNumber = (value) => Number(value) || 0;

const ensureProfileRow = (companyId) =>
    db.query("INSERT IGNORE INTO company_profile (company_id) VALUES (?)", [companyId]);

const loadProfile = async (companyId) => {
    const rows = await query(
        `SELECT ${PROFILE_SELECT}
         FROM company c
         LEFT JOIN company_profile p ON p.company_id = c.company_id
         WHERE c.company_id = ?`,
        [companyId]
    );

    return rows.length > 0 ? formatProfile(rows[0]) : null;
};

router.get("/home", requireAuth("Company"), async (req, res) => {
    const companyId = req.user.id;

    try {
        await ensureProfileRow(companyId);

        const [
            profile,
            jobStats,
            applicantStats,
            activity,
            distribution,
            timeline,
            topJobs,
            todayRows,
        ] = await Promise.all([
            loadProfile(companyId),
            query(
                `SELECT COUNT(*) AS total,
                        COALESCE(SUM(status = 'open'), 0) AS active,
                        COALESCE(SUM(created_at >= NOW() - INTERVAL 30 DAY), 0) AS recent
                 FROM job WHERE company_id = ?`,
                [companyId]
            ),
            query(
                `SELECT COUNT(*) AS total,
                        COALESCE(SUM(ja.applied_at >= NOW() - INTERVAL 7 DAY), 0) AS week,
                        COALESCE(SUM(ja.status = 'shortlisted'), 0) AS shortlisted,
                        COALESCE(SUM(ja.status = 'selected'), 0) AS selected
                 FROM job_application ja
                 JOIN job j ON j.job_id = ja.job_id
                 WHERE j.company_id = ?`,
                [companyId]
            ),
            query(
                `(SELECT 'job' AS type, j.job_name AS title, NULL AS person, NULL AS status, j.created_at AS happened_at
                  FROM job j WHERE j.company_id = ?)
                 UNION ALL
                 (SELECT 'applicant', j.job_name, IF(${CV_VISIBLE}, s.name, 'A student'), ja.status, ja.applied_at
                  FROM job_application ja
                  JOIN job j ON j.job_id = ja.job_id
                  JOIN student s ON s.student_id = ja.student_id
                  WHERE j.company_id = ?)
                 ORDER BY happened_at DESC
                 LIMIT 8`,
                [companyId, companyId]
            ),
            query(
                `SELECT job_type, COUNT(*) AS count
                 FROM job WHERE company_id = ? AND status = 'open'
                 GROUP BY job_type`,
                [companyId]
            ),
            query(
                `SELECT DATE_FORMAT(ja.applied_at, '%Y-%m-%d') AS day, COUNT(*) AS count
                 FROM job_application ja
                 JOIN job j ON j.job_id = ja.job_id
                 WHERE j.company_id = ? AND ja.applied_at >= CURDATE() - INTERVAL 13 DAY
                 GROUP BY DATE_FORMAT(ja.applied_at, '%Y-%m-%d')`,
                [companyId]
            ),
            query(
                `SELECT j.job_name AS name, COUNT(ja.application_id) AS applicants
                 FROM job j
                 LEFT JOIN job_application ja ON ja.job_id = j.job_id
                 WHERE j.company_id = ?
                 GROUP BY j.job_id, j.job_name
                 ORDER BY applicants DESC, j.job_id DESC
                 LIMIT 5`,
                [companyId]
            ),
            query(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today`),
        ]);

        if (!profile) {
            return res.status(404).json({ message: "Account not found" });
        }

        return res.json({
            today: todayRows[0].today,
            company: {
                id: profile.id,
                name: profile.name,
                email: profile.email,
                is_verified: profile.is_verified,
                has_document: profile.has_document,
                logo_url: profile.logo_url,
                tagline: profile.tagline,
                industry: profile.industry,
            },
            completeness: completenessOf(profile),
            stats: {
                total_jobs: toNumber(jobStats[0].total),
                active_jobs: toNumber(jobStats[0].active),
                jobs_last_30_days: toNumber(jobStats[0].recent),
                applicants: toNumber(applicantStats[0].total),
                applicants_last_7_days: toNumber(applicantStats[0].week),
                shortlisted: toNumber(applicantStats[0].shortlisted),
                selected: toNumber(applicantStats[0].selected),
            },
            recent_activity: activity.map((row) => ({
                type: row.type,
                title: row.title,
                person: row.person,
                status: row.status,
                at: row.happened_at,
            })),
            job_distribution: distribution.map((row) => ({
                label: JOB_TYPE_LABELS[row.job_type] || row.job_type,
                value: toNumber(row.count),
            })),
            applications_timeline: timeline.map((row) => ({ day: row.day, count: toNumber(row.count) })),
            top_jobs: topJobs.map((row) => ({ name: row.name, applicants: toNumber(row.applicants) })),
        });
    } catch (err) {
        console.log("Company home error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

router.get("/me/profile", requireAuth("Company"), async (req, res) => {
    try {
        await ensureProfileRow(req.user.id);
        const profile = await loadProfile(req.user.id);

        if (!profile) {
            return res.status(404).json({ message: "Account not found" });
        }

        return res.json({ profile, completeness: completenessOf(profile) });
    } catch (err) {
        console.log("Load company profile error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

router.put("/me/profile", requireAuth("Company"), async (req, res) => {
    const { errors, values } = validateProfile(req.body || {});

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ message: "Please fix the highlighted fields", errors });
    }

    const companyId = req.user.id;

    try {
        await ensureProfileRow(companyId);

        await db.query("UPDATE company SET company_name = ? WHERE company_id = ?", [values.name, companyId]);

        await db.query(
            `UPDATE company_profile SET
                tagline = ?, short_intro = ?, description = ?, mission = ?, vision = ?, story = ?,
                website = ?, industry = ?, company_size = ?, headquarters = ?, founded_year = ?,
                tech_stack = ?, culture = ?, benefits = ?,
                contact_email = ?, contact_phone = ?, linkedin_url = ?, github_url = ?, twitter_url = ?,
                is_public = ?,
                core_values = ?, why_choose_us = ?, services = ?, team_members = ?, achievements = ?, testimonials = ?
             WHERE company_id = ?`,
            [
                values.tagline, values.short_intro, values.description, values.mission, values.vision, values.story,
                values.website, values.industry, values.company_size, values.headquarters, values.founded_year,
                values.tech_stack, values.culture, values.benefits,
                values.contact_email, values.contact_phone, values.linkedin_url, values.github_url, values.twitter_url,
                values.is_public,
                values.core_values, values.why_choose_us, values.services, values.team_members,
                values.achievements, values.testimonials,
                companyId,
            ]
        );

        const profile = await loadProfile(companyId);

        return res.json({ message: "Profile updated", profile, completeness: completenessOf(profile) });
    } catch (err) {
        console.log("Update company profile error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

router.post("/me/logo", requireAuth("Company"), runUpload(logoUploader, LOGO_MB), async (req, res) => {
    const file = req.file;

    if (!file) {
        return res.status(400).json({ message: "No file received" });
    }

    if (!hasValidSignature(file.path, path.extname(file.filename))) {
        fs.unlink(file.path, () => {});
        return res.status(400).json({ message: "That file is not a valid image" });
    }

    const url = `/uploads/company-logos/${file.filename}`;

    try {
        await ensureProfileRow(req.user.id);
        const rows = await query("SELECT logo_url FROM company_profile WHERE company_id = ?", [req.user.id]);
        await db.query("UPDATE company_profile SET logo_url = ? WHERE company_id = ?", [url, req.user.id]);
        deleteStoredFile(rows[0] && rows[0].logo_url);

        return res.json({ message: "Logo updated", logo_url: url });
    } catch (err) {
        fs.unlink(file.path, () => {});
        console.log("Logo upload error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

router.delete("/me/logo", requireAuth("Company"), async (req, res) => {
    try {
        const rows = await query("SELECT logo_url FROM company_profile WHERE company_id = ?", [req.user.id]);
        await db.query("UPDATE company_profile SET logo_url = NULL WHERE company_id = ?", [req.user.id]);
        deleteStoredFile(rows[0] && rows[0].logo_url);

        return res.json({ message: "Logo removed", logo_url: null });
    } catch (err) {
        console.log("Logo delete error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

router.post(
    "/me/document",
    requireAuth("Company"),
    runUpload(documentUploader, DOCUMENT_MB),
    async (req, res) => {
        const file = req.file;

        if (!file) {
            return res.status(400).json({ message: "No file received" });
        }

        if (!hasValidSignature(file.path, path.extname(file.filename))) {
            fs.unlink(file.path, () => {});
            return res.status(400).json({ message: "That file is not a valid PDF, JPG or PNG" });
        }

        const stored = `private/company-documents/${file.filename}`;

        try {
            const rows = await query("SELECT verification_doc_url FROM company WHERE company_id = ?", [
                req.user.id,
            ]);
            await db.query("UPDATE company SET verification_doc_url = ? WHERE company_id = ?", [
                stored,
                req.user.id,
            ]);
            deleteStoredFile(rows[0] && rows[0].verification_doc_url);

            return res.json({ message: "Document uploaded. An admin will review it", has_document: true });
        } catch (err) {
            fs.unlink(file.path, () => {});
            console.log("Document upload error:", err);
            return res.status(500).json({ message: "Something went wrong on the server" });
        }
    }
);

router.put("/me/password", requireAuth("Company"), async (req, res) => {
    const { current_password: current, new_password: next } = req.body || {};

    if (typeof current !== "string" || typeof next !== "string" || !current || !next) {
        return res.status(400).json({ message: "Please fill in all password fields" });
    }

    if (next.length < 8) {
        return res.status(400).json({ message: "New password must be at least 8 characters" });
    }

    if (next === current) {
        return res.status(400).json({ message: "New password must be different from the current one" });
    }

    try {
        const rows = await query("SELECT password_hash FROM company WHERE company_id = ?", [req.user.id]);

        if (rows.length === 0) {
            return res.status(404).json({ message: "Account not found" });
        }

        const matches = await bcrypt.compare(current, rows[0].password_hash);

        if (!matches) {
            return res.status(400).json({ message: "Your current password is incorrect" });
        }

        const hash = await bcrypt.hash(next, 10);
        await db.query("UPDATE company SET password_hash = ? WHERE company_id = ?", [hash, req.user.id]);

        return res.json({ message: "Password updated" });
    } catch (err) {
        console.log("Company password change error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

module.exports = router;