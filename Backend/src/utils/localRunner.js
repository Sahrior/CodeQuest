// "Local" judging engine: runs C++ with the small interpreter from the game part, inside Node.
// Meant for demos and presentations when Judge0 is not available.
//
// It is NOT a sandbox and only understands basic C++ (see cppInterpreter.mjs). For a real
// website use Judge0 (JUDGE_ENGINE=judge0).

let interpreterPromise = null;
const loadInterpreter = () => (interpreterPromise ??= import("./cppInterpreter.mjs"));

const LANGUAGES = {
    cpp: { id: 0, label: "C++ (basic: cin, cout, if, for, while)" },
};

const result = (status_id, status, extra = {}) => ({
    status_id,
    status,
    stdout: "",
    stderr: "",
    compile_output: "",
    message: "",
    time_ms: 0,
    memory_kb: 0,
    ...extra,
});

const at = (error) => (error.line ? `line ${error.line}: ${error.message}` : error.message);

function runOne(interpreter, program, stdin) {
    const started = Date.now();
    const tokens = String(stdin ?? "").split(/\s+/).filter(Boolean);

    try {
        const session = interpreter.createSession(program);
        const turn = session.turn(tokens);
        const time_ms = Date.now() - started;

        if (turn.error) {
            // the interpreter stops endless loops by counting steps: that is our "time limit"
            if (/ran for too long/.test(turn.error.message)) {
                return result(5, "Time Limit Exceeded", { time_ms });
            }
            return result(11, "Runtime Error", { stderr: at(turn.error), time_ms });
        }

        if (!turn.finished) {
            return result(11, "Runtime Error", {
                stderr: "The program tried to read more input than the test provides",
                time_ms,
            });
        }

        return result(3, "Accepted", { stdout: turn.output, time_ms });
    } catch (err) {
        return result(11, "Runtime Error", { stderr: `Runner error: ${err.message}`, time_ms: Date.now() - started });
    }
}

// Same shape as judge0.runBatch: one result per run, in order.
async function runBatch(runs) {
    const interpreter = await loadInterpreter();
    const compiled = new Map(); // every test of a submission uses the same source: compile once

    return runs.map((run) => {
        if (!compiled.has(run.sourceCode)) {
            try {
                compiled.set(run.sourceCode, interpreter.compile(run.sourceCode));
            } catch (err) {
                compiled.set(run.sourceCode, { ok: false, error: { message: `Runner error: ${err.message}` } });
            }
        }

        const c = compiled.get(run.sourceCode);

        if (!c.ok) return result(6, "Compilation Error", { compile_output: at(c.error) });
        return runOne(interpreter, c.program, run.stdin);
    });
}

module.exports = { LANGUAGES, runBatch };