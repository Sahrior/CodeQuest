// Picks how submissions are judged. Set in Backend/.env:
//   JUDGE_ENGINE=judge0   real Judge0 (default): C++, C, Python, Java, JavaScript
//   JUDGE_ENGINE=local    built-in basic C++ interpreter, no Judge0 needed (demos only)
const judge0 = require("./judge0");
const local = require("./localRunner");

const isLocal = () => String(process.env.JUDGE_ENGINE || "").toLowerCase() === "local";

module.exports = {
    getLanguages: () => (isLocal() ? local.LANGUAGES : judge0.LANGUAGES),
    runBatch: (runs) => (isLocal() ? local.runBatch(runs) : judge0.runBatch(runs)),
    sameOutput: judge0.sameOutput,
};