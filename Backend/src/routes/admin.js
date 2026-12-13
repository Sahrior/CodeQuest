const express = require("express");
const fs = require("fs");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");
const { resolveStoredPath, deleteStoredFile } = require("../utils/uploadHelpers");

const router = express.Router();

// Every route in this file is admin-only.
router.use(requireAuth("Admin"));

const COMPANY_STATUSES = ["pending", "approved", "rejected"];
const POST_PAGE_SIZE = 12;
const CHART_MONTHS = 8;

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);
const toNumber = (value) => Number(value) || 0;

const parseId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const serverError = (res, label, err) => {
    console.log(`${label}:`, err);
    return res.status(500).json({ message: "Something went wrong on the server" });
};

const likePattern = (text) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/* ------------------------------------------------------------------ dashboard */

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

// Last N months (oldest first) as { key: "2026-07", label: "Jul" }
const lastMonths = (count) => {
    const now = new Date();
    const months = [];

    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
            key: monthKey(d),
            label: d.toLocaleString("en-US", { month: "short" }),
            start: d,
        });
    }

    return months;
};

router.get("/dashboard", async (req, res) => {
    const months = lastMonths(CHART_MONTHS);
    const since = months[0].start;

    try {
        const [
            studentRows,
            companyRows,
            premiumRows,
            contestRows,
            postRows,
            revenueRows,
            submissionRows,
            contestMonthRows,
            companyEvents,
            verifiedEvents,
            reportEvents,
            contestEvents,
        ] = await Promise.all([
            query(
                `SELECT COUNT(*) AS total,
                        COALESCE(SUM(created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')), 0) AS this_month
                 FROM student`
            ),
            query(
                `SELECT COUNT(*) AS total,
                        COALESCE(SUM(verification_status = 'pending'), 0) AS pending,
                        COALESCE(SUM(verification_status = 'approved'), 0) AS approved,
                        COALESCE(SUM(verification_status = 'rejected'), 0) AS rejected,
                        COALESCE(SUM(created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')), 0) AS this_month
                 FROM company`
            ),
            query(
                `SELECT COUNT(*) AS total,
                        (SELECT COUNT(*) FROM premium_purchase
                         WHERE purchased_at >= DATE_FORMAT(NOW(), '%Y-%m-01')) AS this_month
                 FROM student
                 WHERE is_premium = TRUE AND (premium_expires_at IS NULL OR premium_expires_at > NOW())`
            ),
            query(
                `SELECT COUNT(*) AS active FROM contest WHERE start_time <= NOW() AND end_time >= NOW()`
            ),
            query(
                `SELECT COUNT(*) AS total, COALESCE(SUM(report > 0), 0) AS reported FROM post`
            ),
            query(
                `SELECT DATE_FORMAT(purchased_at, '%Y-%m') AS ym, SUM(amount) AS total
                 FROM premium_purchase WHERE purchased_at >= ? GROUP BY ym`,
                [since]
            ),
            query(
                `SELECT DATE_FORMAT(submitted_at, '%Y-%m') AS ym, COUNT(*) AS total
                 FROM submission WHERE submitted_at >= ? GROUP BY ym`,
                [since]
            ),
            query(
                `SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS total
                 FROM contest WHERE created_at >= ? GROUP BY ym`,
                [since]
            ),
            query(
                `SELECT company_name AS name, created_at AS at
                 FROM company ORDER BY created_at DESC LIMIT 5`
            ),
            query(
                `SELECT company_name AS name, verification_status AS status, verified_at AS at
                 FROM company WHERE verified_at IS NOT NULL ORDER BY verified_at DESC LIMIT 5`
            ),
            query(
                `SELECT pr.post_id, pr.created_at AS at, s.name
                 FROM post_report pr
                 JOIN post p ON p.post_id = pr.post_id
                 JOIN student s ON s.student_id = p.student_id
                 ORDER BY pr.created_at DESC LIMIT 5`
            ),
            query(`SELECT contest_name AS name, created_at AS at FROM contest ORDER BY created_at DESC LIMIT 5`),
        ]);

        const series = (rows) => {
            const byMonth = new Map(rows.map((row) => [row.ym, toNumber(row.total)]));
            return months.map((m) => byMonth.get(m.key) || 0);
        };

        const revenue = series(revenueRows);
        const submissions = series(submissionRows);
        const contests = series(contestMonthRows);

        const activity = [
            ...companyEvents.map((e) => ({
                type: "company_registered",
                title: "New company registered",
                detail: e.name,
                at: e.at,
            })),
            ...verifiedEvents.map((e) =>
                e.status === "rejected"
                    ? { type: "company_rejected", title: "Company rejected", detail: e.name, at: e.at }
                    : { type: "company_verified", title: "Company verified", detail: e.name, at: e.at }
            ),
            ...reportEvents.map((e) => ({
                type: "post_reported",
                title: "Post reported",
                detail: `Post by ${e.name}`,
                at: e.at,
            })),
            ...contestEvents.map((e) => ({
                type: "contest_created",
                title: "Contest created",
                detail: e.name,
                at: e.at,
            })),
        ]
            .sort((a, b) => new Date(b.at) - new Date(a.at))
            .slice(0, 8);

        return res.json({
            stats: {
                students: { total: toNumber(studentRows[0].total), this_month: toNumber(studentRows[0].this_month) },
                companies: {
                    total: toNumber(companyRows[0].total),
                    this_month: toNumber(companyRows[0].this_month),
                    pending: toNumber(companyRows[0].pending),
                    approved: toNumber(companyRows[0].approved),
                    rejected: toNumber(companyRows[0].rejected),
                },
                active_contests: toNumber(contestRows[0].active),
                premium: { total: toNumber(premiumRows[0].total), this_month: toNumber(premiumRows[0].this_month) },
                posts: { total: toNumber(postRows[0].total), reported: toNumber(postRows[0].reported) },
            },
            revenue: {
                this_month: revenue[revenue.length - 1],
                series: months.map((m, i) => ({ month: m.label, value: revenue[i] })),
            },
            activity_chart: months.map((m, i) => ({
                month: m.label,
                submissions: submissions[i],
                contests: contests[i],
            })),
            recent_activity: activity,
        });
    } catch (err) {
        return serverError(res, "Admin dashboard error", err);
    }
});

/* ------------------------------------------------------------------ companies */

router.get("/companies", async (req, res) => {
    const status = COMPANY_STATUSES.includes(req.query.status) ? req.query.status : null;
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";

    const where = [];
    const params = [];

    if (status) {
        where.push("c.verification_status = ?");
        params.push(status);
    }

    if (search) {
        where.push("(c.company_name LIKE ? OR c.email LIKE ?)");
        params.push(likePattern(search), likePattern(search));
    }

    try {
        const [companies, counts] = await Promise.all([
            query(
                `SELECT c.company_id, c.company_name, c.email, c.verification_status AS status,
                        (c.verification_doc_url IS NOT NULL) AS has_document,
                        c.created_at, c.verified_at,
                        p.industry, p.website, p.logo_url
                 FROM company c
                 LEFT JOIN company_profile p ON p.company_id = c.company_id
                 ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
                 ORDER BY c.created_at DESC
                 LIMIT 500`,
                params
            ),
            query(
                `SELECT COUNT(*) AS total,
                        COALESCE(SUM(verification_status = 'pending'), 0) AS pending,
                        COALESCE(SUM(verification_status = 'approved'), 0) AS approved,
                        COALESCE(SUM(verification_status = 'rejected'), 0) AS rejected
                 FROM company`
            ),
        ]);

        return res.json({
            counts: {
                all: toNumber(counts[0].total),
                pending: toNumber(counts[0].pending),
                approved: toNumber(counts[0].approved),
                rejected: toNumber(counts[0].rejected),
            },
            companies: companies.map((c) => ({ ...c, has_document: Boolean(c.has_document) })),
        });
    } catch (err) {
        return serverError(res, "Admin list companies error", err);
    }
});

router.get("/companies/:id", async (req, res) => {
    const companyId = parseId(req.params.id);

    if (!companyId) {
        return res.status(400).json({ message: "Invalid company" });
    }

    try {
        const rows = await query(
            `SELECT c.company_id, c.company_name, c.email, c.verification_status AS status,
                    c.rejection_reason, c.verified_at, c.created_at,
                    (c.verification_doc_url IS NOT NULL) AS has_document,
                    a.name AS reviewed_by,
                    p.logo_url, p.website, p.industry, p.company_size, p.headquarters,
                    p.short_intro, p.contact_email, p.contact_phone,
                    (SELECT COUNT(*) FROM job j WHERE j.company_id = c.company_id) AS job_count
             FROM company c
             LEFT JOIN company_profile p ON p.company_id = c.company_id
             LEFT JOIN admin a ON a.admin_id = c.verified_by
             WHERE c.company_id = ?`,
            [companyId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ message: "Company not found" });
        }

        const row = rows[0];

        return res.json({
            company: { ...row, has_document: Boolean(row.has_document), job_count: toNumber(row.job_count) },
        });
    } catch (err) {
        return serverError(res, "Admin company detail error", err);
    }
});

// The verification paper lives in private storage, so only an admin with a valid token can read it.
router.get("/companies/:id/document", async (req, res) => {
    const companyId = parseId(req.params.id);

    if (!companyId) {
        return res.status(400).json({ message: "Invalid company" });
    }

    try {
        const rows = await query("SELECT verification_doc_url FROM company WHERE company_id = ?", [companyId]);
        const target = rows[0] ? resolveStoredPath(rows[0].verification_doc_url) : null;

        if (!target || !fs.existsSync(target)) {
            return res.status(404).json({ message: "This company has not uploaded a document" });
        }

        res.set({
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
            "Cache-Control": "private, no-store",
        });

        return res.sendFile(target, (err) => {
            if (err && !res.headersSent) {
                res.status(500).json({ message: "Could not read the document" });
            }
        });
    } catch (err) {
        return serverError(res, "Admin company document error", err);
    }
});

const reviewCompany = async (req, res, nextStatus) => {
    const companyId = parseId(req.params.id);

    if (!companyId) {
        return res.status(400).json({ message: "Invalid company" });
    }

    const reason =
        nextStatus === "rejected" && typeof req.body?.reason === "string"
            ? req.body.reason.trim().slice(0, 500) || null
            : null;

    try {
        const [result] = await db.query(
            `UPDATE company
             SET verification_status = ?, is_verified = ?, rejection_reason = ?,
                 verified_by = ?, verified_at = NOW()
             WHERE company_id = ?`,
            [nextStatus, nextStatus === "approved", reason, req.user.id, companyId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Company not found" });
        }

        // A banned company must not keep live job posts.
        if (nextStatus === "rejected") {
            await db.query("UPDATE job SET status = 'closed' WHERE company_id = ? AND status = 'open'", [companyId]);
        }

        return res.json({
            status: nextStatus,
            message:
                nextStatus === "approved"
                    ? "Company approved"
                    : "Company rejected and its account has been banned",
        });
    } catch (err) {
        return serverError(res, "Admin review company error", err);
    }
};

// Approving a rejected company also lifts its ban.
router.post("/companies/:id/approve", (req, res) => reviewCompany(req, res, "approved"));
router.post("/companies/:id/reject", (req, res) => reviewCompany(req, res, "rejected"));

/* ---------------------------------------------------------------------- posts */

router.get("/posts", async (req, res) => {
    const filter = req.query.filter === "all" ? "all" : "reported";
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    const page = Math.max(0, Math.floor(Number(req.query.page)) || 0);

    const where = [];
    const params = [];

    if (filter === "reported") where.push("p.report > 0");

    if (search) {
        where.push("(p.content LIKE ? OR s.name LIKE ?)");
        params.push(likePattern(search), likePattern(search));
    }

    try {
        const [rows, counts] = await Promise.all([
            query(
                `SELECT p.post_id, p.content, p.image_url, p.report, p.created_at,
                        s.student_id AS author_id, s.name AS author_name, s.email AS author_email,
                        s.profile_pic_url,
                        (SELECT COUNT(*) FROM post_like pl WHERE pl.post_id = p.post_id) AS like_count
                 FROM post p
                 JOIN student s ON s.student_id = p.student_id
                 ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
                 ORDER BY ${filter === "reported" ? "p.report DESC," : ""} p.post_id DESC
                 LIMIT ? OFFSET ?`,
                [...params, POST_PAGE_SIZE + 1, page * POST_PAGE_SIZE]
            ),
            query(`SELECT COUNT(*) AS total, COALESCE(SUM(report > 0), 0) AS reported FROM post`),
        ]);

        return res.json({
            counts: { all: toNumber(counts[0].total), reported: toNumber(counts[0].reported) },
            posts: rows.slice(0, POST_PAGE_SIZE).map((row) => ({
                post_id: row.post_id,
                content: row.content,
                image_url: row.image_url,
                report: toNumber(row.report),
                like_count: toNumber(row.like_count),
                created_at: row.created_at,
                author: {
                    id: row.author_id,
                    name: row.author_name,
                    email: row.author_email,
                    profile_pic_url: row.profile_pic_url,
                },
            })),
            has_more: rows.length > POST_PAGE_SIZE,
        });
    } catch (err) {
        return serverError(res, "Admin list posts error", err);
    }
});

router.get("/posts/:id/reports", async (req, res) => {
    const postId = parseId(req.params.id);

    if (!postId) {
        return res.status(400).json({ message: "Invalid post" });
    }

    try {
        const reports = await query(
            `SELECT pr.reason, pr.created_at, s.student_id, s.name
             FROM post_report pr
             JOIN student s ON s.student_id = pr.student_id
             WHERE pr.post_id = ?
             ORDER BY pr.created_at DESC`,
            [postId]
        );

        return res.json({ reports });
    } catch (err) {
        return serverError(res, "Admin post reports error", err);
    }
});

router.delete("/posts/:id", async (req, res) => {
    const postId = parseId(req.params.id);

    if (!postId) {
        return res.status(400).json({ message: "Invalid post" });
    }

    try {
        const rows = await query("SELECT image_url FROM post WHERE post_id = ?", [postId]);

        if (rows.length === 0) {
            return res.status(404).json({ message: "Post not found" });
        }

        // Likes, comments and reports are removed by ON DELETE CASCADE.
        await db.query("DELETE FROM post WHERE post_id = ?", [postId]);
        deleteStoredFile(rows[0].image_url);

        return res.json({ message: "Post deleted from the platform" });
    } catch (err) {
        return serverError(res, "Admin delete post error", err);
    }
});

// Keeps the post but clears its reports (used when a report turns out to be unfounded).
router.post("/posts/:id/dismiss-reports", async (req, res) => {
    const postId = parseId(req.params.id);

    if (!postId) {
        return res.status(400).json({ message: "Invalid post" });
    }

    try {
        const [exists] = await db.query("SELECT 1 FROM post WHERE post_id = ?", [postId]);

        if (exists.length === 0) {
            return res.status(404).json({ message: "Post not found" });
        }

        await db.query("DELETE FROM post_report WHERE post_id = ?", [postId]);
        await db.query("UPDATE post SET report = 0 WHERE post_id = ?", [postId]);

        return res.json({ message: "Reports dismissed" });
    } catch (err) {
        return serverError(res, "Admin dismiss reports error", err);
    }
});

module.exports = router;