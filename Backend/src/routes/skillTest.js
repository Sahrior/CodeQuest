const express = require("express");
const db = require("../config/db").promise();
const requireAuth = require("../middleware/authMiddleware");

const router = express.Router();

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const QUESTION_COUNT = 12;
const PASS_PERCENT = 70;
const CATEGORIES = {
    tech_stack: "technology / framework / tool",
    preferred_languages: "programming language",
    algorithms: "algorithm or data structure topic",
};

// created automatically, no manual migration needed
const ready = db.query(`CREATE TABLE IF NOT EXISTS skill_test_attempts (
    attempt_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    category VARCHAR(30) NOT NULL,
    topic VARCHAR(40) NOT NULL,
    questions JSON NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'active',
    score INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)`);
ready.catch((err) => console.log("Skill test table error:", err.message));

const parseList = (value) => {
    if (Array.isArray(value)) return value;
    try { return JSON.parse(value) || []; } catch { return []; }
};
const has = (list, topic) => list.some((item) => item.toLowerCase() === topic.toLowerCase());

const loadList = async (studentId, column) => {
    // column is always one of the CATEGORIES keys
    const [rows] = await db.query(`SELECT ${column} AS list FROM student WHERE student_id = ?`, [studentId]);
    return parseList(rows[0]?.list);
};

async function generateQuestions(category, topic) {
    const prompt = `Write ${QUESTION_COUNT} multiple choice questions that test real working knowledge of the ${CATEGORIES[category]} named "${topic}".
Mix easy, medium and hard. Each has exactly 4 options and one correct answer. Put code inline or with line breaks as plain text.
If "${topic}" is not a real ${CATEGORIES[category]}, return an empty questions array.
Return JSON: {"questions":[{"question":"","options":["","","",""],"answer":0}]} where answer is the index of the correct option.`;

    for (let tryNo = 1; tryNo <= 2; tryNo++) {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json" },
            }),
            signal: AbortSignal.timeout(90000),
        });

        if ([429, 503].includes(res.status) && tryNo === 1) {
            await new Promise((r) => setTimeout(r, 3000));
            continue;
        }
        if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);

        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        return (JSON.parse(text).questions || []).filter(
            (q) => q.question && q.options?.length === 4 && [0, 1, 2, 3].includes(q.answer)
        ).slice(0, QUESTION_COUNT);
    }
}

router.post("/skill-test/start", requireAuth("Student"), async (req, res) => {
    const { category } = req.body || {};
    const topic = String(req.body?.topic || "").trim();

    if (!Object.hasOwn(CATEGORIES, category) || !/^[A-Za-z0-9 .+#/()-]{1,40}$/.test(topic)) {
        return res.status(400).json({ message: "Invalid topic" });
    }
    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ message: "GEMINI_API_KEY is missing in Backend/.env" });
    }

    try {
        await ready;
        const list = await loadList(req.user.id, category);
        if (has(list, topic)) return res.status(409).json({ message: `${topic} is already on your profile` });
        if (list.length >= 20) return res.status(409).json({ message: "You can add at most 20 items" });

        const questions = await generateQuestions(category, topic);
        if (questions.length < 10) {
            return res.status(422).json({ message: `Could not build a test for "${topic}". Check the name and try again` });
        }

        await db.query("UPDATE skill_test_attempts SET status = 'aborted' WHERE student_id = ? AND status = 'active'", [req.user.id]);
        const [result] = await db.query(
            "INSERT INTO skill_test_attempts (student_id, category, topic, questions) VALUES (?, ?, ?, ?)",
            [req.user.id, category, topic, JSON.stringify(questions)]
        );

        // the correct answers never leave the server
        return res.json({
            attemptId: result.insertId,
            passPercent: PASS_PERCENT,
            questions: questions.map(({ question, options }) => ({ question, options })),
        });
    } catch (err) {
        console.log("Skill test start error:", err.message);
        return res.status(502).json({ message: "Could not generate the test. Please try again" });
    }
});

// marks the attempt finished; returns false if it was already finished
const close = async (id, studentId, status) => {
    const [result] = await db.query(
        "UPDATE skill_test_attempts SET status = ? WHERE attempt_id = ? AND student_id = ? AND status = 'active'",
        [status, id, studentId]
    );
    return result.affectedRows === 1;
};

router.post("/skill-test/:id/abort", requireAuth("Student"), async (req, res) => {
    try {
        await close(req.params.id, req.user.id, "aborted");
        return res.json({ message: "Test ended" });
    } catch (err) {
        console.log("Skill test abort error:", err.message);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

router.post("/skill-test/:id/submit", requireAuth("Student"), async (req, res) => {
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    try {
        if (!(await close(req.params.id, req.user.id, "done"))) {
            return res.status(409).json({ message: "This test has already ended" });
        }
        const [rows] = await db.query("SELECT category, topic, questions FROM skill_test_attempts WHERE attempt_id = ?", [req.params.id]);
        const { category, topic } = rows[0];
        const questions = parseList(rows[0].questions);
        const score = questions.filter((q, i) => answers[i] === q.answer).length;
        const passed = score * 100 >= questions.length * PASS_PERCENT;

        await db.query("UPDATE skill_test_attempts SET score = ? WHERE attempt_id = ?", [score, req.params.id]);

        if (passed) {
            const list = await loadList(req.user.id, category);
            if (!has(list, topic) && list.length < 20) {
                await db.query(`UPDATE student SET ${category} = ? WHERE student_id = ?`, [JSON.stringify([...list, topic]), req.user.id]);
            }
        }
        return res.json({ passed, score, total: questions.length });
    } catch (err) {
        console.log("Skill test submit error:", err.message);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
});

module.exports = router;