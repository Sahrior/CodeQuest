// Thin client for Judge0 (https://github.com/judge0/judge0).
//
// .env settings
//   JUDGE0_URL              default http://localhost:2358   (self-hosted)  or  https://judge0-ce.p.rapidapi.com
//   JUDGE0_AUTH_TOKEN       optional, sent as X-Auth-Token (self-hosted with AUTHN_TOKEN set)
//   JUDGE0_RAPIDAPI_KEY     optional, for the RapidAPI hosted version
//   JUDGE0_RAPIDAPI_HOST    default judge0-ce.p.rapidapi.com
//   JUDGE0_LANGUAGE_IDS     optional JSON to override ids, e.g. {"cpp":105,"python":100}

const BATCH_SIZE = 20; // Judge0's default MAX_SUBMISSION_BATCH_SIZE
const MAX_CPU_SECONDS = 15;
const MAX_WALL_SECONDS = 20;
const MAX_MEMORY_KB = 512000;
const POLL_DEADLINE_MS = 90 * 1000;

// Keys are what we store in submission.language. Ids are Judge0 CE 1.13 defaults.
const DEFAULT_LANGUAGES = {
    cpp: { id: 54, label: "C++17 (GCC 9.2)" },
    c: { id: 50, label: "C (GCC 9.2)" },
    python: { id: 71, label: "Python 3.8" },
    java: { id: 62, label: "Java 13 (class must be Main)" },
    javascript: { id: 63, label: "JavaScript (Node 12)" },
};

const LANGUAGES = (() => {
    const merged = { ...DEFAULT_LANGUAGES };
    try {
        const overrides = JSON.parse(process.env.JUDGE0_LANGUAGE_IDS || "{}");
        for (const [key, id] of Object.entries(overrides)) {
            if (merged[key] && Number.isInteger(id)) merged[key] = { ...merged[key], id };
        }
    } catch {
        console.log("JUDGE0_LANGUAGE_IDS is not valid JSON, using defaults");
    }
    return merged;
})();

const baseUrl = () => (process.env.JUDGE0_URL || "http://localhost:2358").replace(/\/+$/, "");

const authHeaders = () => {
    const headers = { "Content-Type": "application/json" };
    if (process.env.JUDGE0_AUTH_TOKEN) headers["X-Auth-Token"] = process.env.JUDGE0_AUTH_TOKEN;
    if (process.env.JUDGE0_RAPIDAPI_KEY) {
        headers["X-RapidAPI-Key"] = process.env.JUDGE0_RAPIDAPI_KEY;
        headers["X-RapidAPI-Host"] = process.env.JUDGE0_RAPIDAPI_HOST || "judge0-ce.p.rapidapi.com";
    }
    return headers;
};

const toBase64 = (text) => Buffer.from(String(text ?? ""), "utf8").toString("base64");
const fromBase64 = (text) => (text ? Buffer.from(text, "base64").toString("utf8") : "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function judge0(path, options = {}) {
    let res;

    try {
        res = await fetch(baseUrl() + path, {
            ...options,
            headers: authHeaders(),
            signal: AbortSignal.timeout(30000),
        });
    } catch {
        throw new Error(`Cannot reach Judge0 at ${baseUrl()}. Is it running?`);
    }

    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Judge0 answered ${res.status}: ${text.slice(0, 300)}`);
    }

    return res.json();
}

const chunk = (list, size) => {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
};

const normalize = (s) => ({
    status_id: s.status.id,
    status: s.status.description,
    stdout: fromBase64(s.stdout),
    stderr: fromBase64(s.stderr),
    compile_output: fromBase64(s.compile_output),
    message: fromBase64(s.message),
    time_ms: Math.round((parseFloat(s.time) || 0) * 1000),
    memory_kb: Number(s.memory) || 0,
});

/**
 * Runs many (source, stdin) pairs at once.
 * runs: [{ sourceCode, languageId, stdin, timeLimitMs, memoryLimitKb }]
 * returns one normalized result per run, in the same order.
 */
async function runBatch(runs) {
    const tokens = [];

    for (const group of chunk(runs, BATCH_SIZE)) {
        const created = await judge0("/submissions/batch?base64_encoded=true", {
            method: "POST",
            body: JSON.stringify({
                submissions: group.map((run) => {
                    const cpu = Math.min(Math.max(run.timeLimitMs / 1000, 0.1), MAX_CPU_SECONDS);

                    return {
                        source_code: toBase64(run.sourceCode),
                        language_id: run.languageId,
                        stdin: toBase64(run.stdin),
                        cpu_time_limit: cpu,
                        wall_time_limit: Math.min(cpu * 3 + 2, MAX_WALL_SECONDS),
                        memory_limit: Math.min(Math.max(run.memoryLimitKb, 2048), MAX_MEMORY_KB),
                    };
                }),
            }),
        });

        for (const item of created) {
            if (!item.token) throw new Error(`Judge0 rejected a submission: ${JSON.stringify(item).slice(0, 200)}`);
            tokens.push(item.token);
        }
    }

    const results = new Array(tokens.length).fill(null);
    const deadline = Date.now() + POLL_DEADLINE_MS;
    let delay = 500;

    for (;;) {
        const waiting = tokens.map((_, i) => i).filter((i) => results[i] === null);
        if (waiting.length === 0) return results;

        for (const group of chunk(waiting, BATCH_SIZE)) {
            const fields = "token,status,stdout,stderr,compile_output,message,time,memory";
            const data = await judge0(
                `/submissions/batch?base64_encoded=true&fields=${fields}&tokens=${group.map((i) => tokens[i]).join(",")}`
            );

            (data.submissions || []).forEach((s, k) => {
                // status id 1 = in queue, 2 = processing, anything above is final
                if (s && s.status && s.status.id > 2) results[group[k]] = normalize(s);
            });
        }

        if (results.every((r) => r !== null)) return results;
        if (Date.now() > deadline) throw new Error("Judge0 took too long to answer");

        await sleep(delay);
        delay = Math.min(delay * 1.3, 2000);
    }
}

// Codeforces-style default checker: compare whitespace-separated tokens.
function sameOutput(actual, expected) {
    const a = String(actual ?? "").split(/\s+/).filter(Boolean);
    const b = String(expected ?? "").split(/\s+/).filter(Boolean);

    return a.length === b.length && a.every((token, i) => token === b[i]);
}

module.exports = { LANGUAGES, runBatch, sameOutput };