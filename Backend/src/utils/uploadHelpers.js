const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const BACKEND_ROOT = path.join(__dirname, "..", "..");
const PUBLIC_ROOT = path.join(BACKEND_ROOT, "uploads");
const PRIVATE_ROOT = path.join(BACKEND_ROOT, "private-uploads");

const IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
};

const DOCUMENT_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
};

// accepted for job applications
const CV_TYPES = {
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};

const SIGNATURES = {
    ".doc": [0xd0, 0xcf, 0x11, 0xe0],
    ".docx": [0x50, 0x4b, 0x03, 0x04],
    ".png": [0x89, 0x50, 0x4e, 0x47],
    ".jpg": [0xff, 0xd8, 0xff],
    ".pdf": [0x25, 0x50, 0x44, 0x46],
};

const hasValidSignature = (filePath, extension) => {
    const fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(12);
    fs.readSync(fd, buffer, 0, 12, 0);
    fs.closeSync(fd);

    if (extension === ".webp") {
        return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
    }

    // a .docx is a zip, so also make sure it holds a Word document
    if (extension === ".docx" && !fs.readFileSync(filePath).includes("word/")) return false;

    const signature = SIGNATURES[extension];
    return Boolean(signature) && signature.every((byte, index) => buffer[index] === byte);
};

const makeUploader = ({ root, folder, types, maxBytes, field }) => {
    const directory = path.join(root, folder);
    fs.mkdirSync(directory, { recursive: true });

    return multer({
        storage: multer.diskStorage({
            destination: directory,
            filename: (req, file, cb) =>
                cb(null, `${crypto.randomBytes(16).toString("hex")}${types[file.mimetype]}`),
        }),
        limits: { fileSize: maxBytes, files: 1 },
        fileFilter: (req, file, cb) => {
            if (types[file.mimetype]) return cb(null, true);
            return cb(new Error("UNSUPPORTED_TYPE"));
        },
    }).single(field);
};

const runUpload = (uploader, maxMegabytes) => (req, res, next) => {
    uploader(req, res, (err) => {
        if (!err) return next();

        if (err.code === "LIMIT_FILE_SIZE") {
            return res
                .status(413)
                .json({ message: `That file is too large. The limit is ${maxMegabytes} MB` });
        }

        if (err.message === "UNSUPPORTED_TYPE") {
            return res.status(400).json({ message: "That file type is not supported" });
        }

        if (err.code === "LIMIT_UNEXPECTED_FILE") {
            return res.status(400).json({ message: "Unexpected file field" });
        }

        console.log("Upload error:", err);
        return res.status(400).json({ message: "Upload failed" });
    });
};

const resolveStoredPath = (stored) => {
    if (typeof stored !== "string") return null;

    let base;
    let relative;

    if (stored.startsWith("/uploads/")) {
        base = PUBLIC_ROOT;
        relative = stored.slice("/uploads/".length);
    } else if (stored.startsWith("private/")) {
        base = PRIVATE_ROOT;
        relative = stored.slice("private/".length);
    } else {
        return null;
    }

    const target = path.join(base, relative);
    return target.startsWith(base + path.sep) ? target : null;
};

const deleteStoredFile = (stored) => {
    const target = resolveStoredPath(stored);
    if (target) fs.unlink(target, () => {});
};

module.exports = {
    PUBLIC_ROOT,
    PRIVATE_ROOT,
    IMAGE_TYPES,
    DOCUMENT_TYPES,
    CV_TYPES,
    hasValidSignature,
    makeUploader,
    runUpload,
    deleteStoredFile,
    resolveStoredPath,
};