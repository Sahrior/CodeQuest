const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const db = require("../config/db").promise();
const {
    PRIVATE_ROOT,
    DOCUMENT_TYPES,
    hasValidSignature,
    makeUploader,
    runUpload,
} = require("../utils/uploadHelpers");

const router = express.Router();

const MAX_DOCUMENT_MB = 10;

const documentUploader = makeUploader({
    root: PRIVATE_ROOT,
    folder: "company-documents",
    types: DOCUMENT_TYPES,
    maxBytes: MAX_DOCUMENT_MB * 1024 * 1024,
    field: "document",
});

const isLongEnough = (password) =>
    typeof password === "string" && password.length >= 8;

const createToken = (id, role) =>
    jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "7d" });

const cleanWebsite = (value) => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) return null;

    const withProtocol = /^https?:\/\//i.test(text) ? text : `https://${text}`;

    try {
        const url = new URL(withProtocol);
        if (!["http:", "https:"].includes(url.protocol) || withProtocol.length > 255) return undefined;
        return withProtocol;
    } catch {
        return undefined;
    }
};

router.post("/signup", runUpload(documentUploader, MAX_DOCUMENT_MB), async (req, res) => {
    const { role } = req.body;
    const file = req.file || null;

    const discardFile = () => {
        if (file) fs.unlink(file.path, () => {});
    };

    try {
        if (role === "Student") {
            discardFile();

            const { fullName, email, education, password } = req.body;

            if (!fullName || !email || !password) {
                return res.status(400).json({ message: "Please fill in all required fields" });
            }

            if (!isLongEnough(password)) {
                return res.status(400).json({ message: "Password must be at least 8 characters" });
            }

            const passwordHash = await bcrypt.hash(password, 10);

            await db.query(
                "INSERT INTO student (name, email, password_hash, education_level) VALUES (?, ?, ?, ?)",
                [fullName, email, passwordHash, education || null]
            );

            return res.status(201).json({ message: "Student account created" });
        }

        if (role === "Company") {
            const { companyName, website, industry, contactEmail, password } = req.body;

            if (!companyName || !contactEmail || !password) {
                discardFile();
                return res.status(400).json({ message: "Please fill in all required fields" });
            }

            if (String(companyName).trim().length > 150 || String(contactEmail).trim().length > 150) {
                discardFile();
                return res.status(400).json({ message: "Company name and email must be under 150 characters" });
            }

            if (!isLongEnough(password)) {
                discardFile();
                return res.status(400).json({ message: "Password must be at least 8 characters" });
            }

            const cleanSite = cleanWebsite(website);

            if (cleanSite === undefined) {
                discardFile();
                return res.status(400).json({ message: "Please enter a valid website address" });
            }

            if (file && !hasValidSignature(file.path, path.extname(file.filename))) {
                discardFile();
                return res
                    .status(400)
                    .json({ message: "That document is not a valid PDF, JPG or PNG file" });
            }

            const documentPath = file ? `private/company-documents/${file.filename}` : null;
            const passwordHash = await bcrypt.hash(password, 10);

            const [result] = await db.query(
                "INSERT INTO company (company_name, email, password_hash, verification_doc_url) VALUES (?, ?, ?, ?)",
                [String(companyName).trim(), String(contactEmail).trim(), passwordHash, documentPath]
            );

            await db.query(
                "INSERT INTO company_profile (company_id, website, industry, contact_email) VALUES (?, ?, ?, ?)",
                [result.insertId, cleanSite, industry || null, String(contactEmail).trim()]
            );

            return res.status(201).json({
                message: "Company account created. An admin will verify it before you can post jobs.",
            });
        }

        discardFile();
        return res.status(403).json({ message: "This account type cannot be created here" });
    } catch (err) {
        discardFile();

        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ message: "An account with this email already exists" });
        }

        console.log("Signup error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

const loginQueries = {
    Student: "SELECT student_id AS id, name, password_hash FROM student WHERE email = ?",
    Company: "SELECT company_id AS id, company_name AS name, password_hash, verification_status FROM company WHERE email = ?",
    Admin: "SELECT admin_id AS id, name, password_hash FROM admin WHERE login_key = ?",
};

router.post("/login", async (req, res) => {
    const { id, password, role } = req.body;
    const sql = loginQueries[role];

    if (typeof sql !== "string" || !id || !password) {
        return res.status(400).json({ message: "Please fill in all required fields" });
    }

    try {
        const [rows] = await db.query(sql, [id]);
        const user = rows[0];

        const passwordMatches = user && (await bcrypt.compare(password, user.password_hash));

        if (!passwordMatches) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        if (role === "Company" && user.verification_status === "rejected") {
            return res.status(403).json({
                message:
                    "This company account has been banned because its verification was rejected. Please contact CodeQuest support.",
            });
        }

        return res.json({
            token: createToken(user.id, role),
            user: { id: user.id, name: user.name, role },
        });
    } catch (err) {
        console.log("Login error:", err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

module.exports = router;