// Runs the model trained by AI-Detector/train_model.py. No Python needed on the server.
const db = require("../config/db").promise();
const { intercept, features } = require("./model.json");

const FLAG_AT = 50;  // shown as suspicious
const BLOCK_AT = 80; // removed from the contest until someone unblocks it

function aiScore(code) {
    const chars = Array.from(String(code).replace(/\r\n/g, "\n").replace(/\s\s+/g, " "));
    const counts = new Map();
    for (let n = 3; n <= 5; n++) {
        for (let i = 0; i + n <= chars.length; i++) {
            const gram = chars.slice(i, i + n).join("");
            if (Object.hasOwn(features, gram)) counts.set(gram, (counts.get(gram) || 0) + 1);
        }
    }
    let dot = 0;
    let norm = 0;
    for (const [gram, count] of counts) {
        const [idf, coef] = features[gram];
        const value = (1 + Math.log(count)) * idf;
        dot += value * coef;
        norm += value * value;
    }
    const z = intercept + (norm ? dot / Math.sqrt(norm) : 0);
    return Math.round(10000 / (1 + Math.exp(-z))) / 100;
}

// Scores one contest submission. A manual block/unblock is never overwritten.
async function checkSubmission(submissionId) {
    const [[sub]] = await db.query(
        "SELECT code FROM submission WHERE submission_id = ? AND contest_id IS NOT NULL",
        [submissionId]
    );
    if (!sub) return;
    const score = aiScore(sub.code);
    await db.query(
        `INSERT INTO submission_review (submission_id, ai_score, is_flagged, is_blocked)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE ai_score = VALUES(ai_score), is_flagged = VALUES(is_flagged),
             is_blocked = IF(manual_override, is_blocked, VALUES(is_blocked))`,
        [submissionId, score, score >= FLAG_AT, score >= BLOCK_AT]
    );
}

module.exports = { aiScore, checkSubmission };