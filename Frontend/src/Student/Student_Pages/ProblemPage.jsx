import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Card, Chips, Empty } from "../Student_Components/shared";
import Markdown from "../../components/Markdown";
import {
  RATING_COLOR,
  VerdictBadge,
  btnGhost,
  btnSolid,
  formatCountdown,
  formatDateTime,
  inputCls,
  studentRequest,
  useNow,
} from "../Student_Components/contestShared";

// Starter code per language. Keys match the backend (utils/judge0.js).
const TEMPLATES = {
  cpp: "#include <iostream>\nusing namespace std;\n\nint main() {\n\n    return 0;\n}\n",
  c: "#include <stdio.h>\n\nint main(void) {\n\n    return 0;\n}\n",
  python: "import sys\ninput = sys.stdin.readline\n\ndef main():\n    pass\n\nmain()\n",
  java: "import java.util.*;\nimport java.io.*;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n\n    }\n}\n",
  javascript: "const lines = require('fs').readFileSync(0, 'utf8').split('\\n');\n\n",
};

const POLL_MS = 1000;
const MAX_POLLS = 120;

function SampleBlock({ index, sample }) {
  const [copied, setCopied] = useState("");

  const copy = async (which, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(""), 1200);
    } catch {
      // clipboard not available, ignore
    }
  };

  const box = (title, text, which) => (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-stone-500">
        <span>{title}</span>
        <button type="button" onClick={() => copy(which, text)} className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold text-orange-600 hover:underline">
          {copied === which ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="m-0 overflow-x-auto rounded-lg border border-stone-200 bg-stone-50 p-3 font-mono text-[13px] text-stone-900">{text}</pre>
    </div>
  );

  return (
    <div className="mb-4">
      <div className="mb-2 text-sm font-semibold text-stone-800">Example {index + 1}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {box("Input", sample.input, "in")}
        {box("Output", sample.output, "out")}
      </div>
      {sample.explanation && <p className="m-0 mt-2 text-sm text-stone-600"><strong>Note:</strong> {sample.explanation}</p>}
    </div>
  );
}

// key = remount when the problem changes, so every problem starts with its own saved code
export default function ProblemPage() {
  const { problemId, contestId } = useParams();
  return <ProblemView key={`${problemId}-${contestId || ""}`} problemId={problemId} contestId={contestId} />;
}

const savedCode = (problemId, language) =>
  localStorage.getItem(`cq-code-${problemId}-${language}`) ?? TEMPLATES[language] ?? "";

function ProblemView({ problemId, contestId }) {
  const navigate = useNavigate();

  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState(() => localStorage.getItem("cq-language") || "cpp");
  const [code, setCode] = useState(() => savedCode(problemId, language));
  const [result, setResult] = useState(null); // current submission being judged / just judged
  const [history, setHistory] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const pollRef = useRef(null);

  const contestQuery = contestId ? `?contest=${contestId}` : "";
  const now = useNow();

  const loadHistory = useCallback(() => {
    studentRequest(navigate, `/problems/${problemId}/submissions`).then((d) => setHistory(d.submissions)).catch(() => {});
  }, [problemId, navigate]);

  useEffect(() => {
    studentRequest(navigate, `/problems/${problemId}${contestQuery}`)
      .then((d) => {
        setInfo(d);

        // the server decides which languages exist: if the saved one is not offered, use the first
        const keys = d.languages.map((l) => l.key);
        const saved = localStorage.getItem("cq-language") || "cpp";
        if (!keys.includes(saved)) {
          setLanguage(keys[0]);
          setCode(savedCode(problemId, keys[0]));
        }
      })
      .catch((err) => setError(err.message));
    loadHistory();
    return () => clearTimeout(pollRef.current);
  }, [problemId, contestQuery, navigate, loadHistory]);

  const changeLanguage = (next) => {
    setLanguage(next);
    localStorage.setItem("cq-language", next);
    setCode(savedCode(problemId, next)); // restore the draft for that language
  };

  const onCodeChange = (value) => {
    setCode(value);
    localStorage.setItem(`cq-code-${problemId}-${language}`, value);
  };

  const onKeyDown = (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const { selectionStart: s, selectionEnd: end } = e.target;
    const next = `${code.slice(0, s)}    ${code.slice(end)}`;
    onCodeChange(next);
    requestAnimationFrame(() => {
      e.target.selectionStart = e.target.selectionEnd = s + 4;
    });
  };

  // asks the server every second until Judge0 has finished the submission
  const poll = useCallback(
    (submissionId) => {
      let count = 0;

      const tick = () => {
        pollRef.current = setTimeout(async () => {
          try {
            const { submission } = await studentRequest(navigate, `/submissions/${submissionId}`);
            setResult(submission);

            if (submission.verdict === "pending" && ++count < MAX_POLLS) return tick();
            loadHistory();
          } catch (err) {
            setMessage(err.message);
          }
        }, POLL_MS);
      };

      tick();
    },
    [navigate, loadHistory]
  );

  const submit = async () => {
    clearTimeout(pollRef.current);
    setSubmitting(true);
    setMessage("");

    try {
      const { submission_id } = await studentRequest(navigate, "/submissions", {
        method: "POST",
        body: {
          problem_id: Number(problemId),
          contest_id: contestId ? Number(contestId) : undefined,
          language,
          code,
        },
      });

      setResult({ submission_id, verdict: "pending" });
      poll(submission_id);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const problem = info?.problem;
  const inContest = info?.mode === "contest";
  const endMs = inContest ? new Date(info.contest.end_time).getTime() : 0;
  const judging = result?.verdict === "pending";
  const backTo = contestId ? `/student/compete/${contestId}` : "/student/practice";

  return (
    <div className="min-h-screen bg-orange-50 text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to={backTo} className="text-sm font-medium text-orange-600 no-underline hover:underline">
            ← {contestId ? "Back to contest" : "Back to practice"}
          </Link>
          {inContest && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold tabular-nums text-emerald-700">
              {info.contest.contest_name} • {formatCountdown(endMs - now)} left
            </span>
          )}
        </div>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!info && !error && <p className="text-sm text-stone-500">Loading problem...</p>}

        {problem && (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {/* Statement */}
            <Card className="lg:max-h-[calc(100vh-150px)] lg:overflow-y-auto">
              <div className="mb-4 border-b border-orange-100 pb-4 text-center">
                <h1 className="m-0 text-2xl font-bold">
                  {problem.label ? `${problem.label}. ` : ""}
                  {problem.problem_name}
                </h1>
                <p className="m-0 mt-1.5 text-xs text-stone-500">
                  time limit per test: {problem.time_limit_ms / 1000} s &nbsp;•&nbsp; memory limit: {problem.memory_limit_mb} MB
                </p>
                {(problem.rating || problem.tags.length > 0) && (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    {problem.rating && (
                      <span className="text-xs font-semibold" style={{ color: RATING_COLOR(problem.rating) }}>
                        Rating {problem.rating}
                      </span>
                    )}
                    <Chips items={problem.tags} tone="bg-orange-100 text-orange-700" />
                  </div>
                )}
              </div>

              <Markdown>{problem.statement}</Markdown>

              <h3 className="mb-1 mt-5 text-base font-bold">Input</h3>
              <Markdown>{problem.input_format}</Markdown>

              <h3 className="mb-1 mt-5 text-base font-bold">Output</h3>
              <Markdown>{problem.output_format}</Markdown>

              {problem.constraints_text && (
                <>
                  <h3 className="mb-1 mt-5 text-base font-bold">Constraints</h3>
                  <Markdown>{problem.constraints_text}</Markdown>
                </>
              )}

              {problem.samples.length > 0 && (
                <>
                  <h3 className="mb-2 mt-5 text-base font-bold">{problem.samples.length > 1 ? "Examples" : "Example"}</h3>
                  {problem.samples.map((s, i) => (
                    <SampleBlock key={i} index={i} sample={s} />
                  ))}
                </>
              )}

              {problem.editorial && (
                <details className="mt-5 rounded-lg border border-orange-100 bg-orange-50/50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-orange-700">Editorial</summary>
                  <div className="mt-3">
                    <Markdown>{problem.editorial}</Markdown>
                  </div>
                </details>
              )}
            </Card>

            {/* Editor + results */}
            <div className="space-y-4">
              <Card title="Your solution">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <select
                    className={`${inputCls} cursor-pointer`}
                    value={language}
                    onChange={(e) => changeLanguage(e.target.value)}
                  >
                    {info.languages.map((l) => (
                      <option key={l.key} value={l.key}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => window.confirm("Replace your code with the starter template?") && onCodeChange(TEMPLATES[language] || "")}
                  >
                    Reset
                  </button>
                </div>

                <textarea
                  value={code}
                  onChange={(e) => onCodeChange(e.target.value)}
                  onKeyDown={onKeyDown}
                  spellCheck={false}
                  rows={20}
                  className="block w-full resize-y rounded-lg border border-stone-300 bg-stone-900 p-3 font-mono text-[13px] leading-relaxed text-stone-100 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-200"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-stone-500">Judged on all test cases. Your code is saved in this browser as you type.</span>
                  <button type="button" className={btnSolid} disabled={submitting || judging} onClick={submit}>
                    {submitting ? "Sending..." : judging ? "Judging..." : "Submit"}
                  </button>
                </div>

                {message && <p className="m-0 mt-3 text-sm text-red-600">{message}</p>}

                {result && (
                  <div className="mt-4 rounded-xl border border-orange-100 bg-orange-50/60 p-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <VerdictBadge verdict={result.verdict} failedTest={result.failed_test} blocked={result.is_blocked} aiScore={result.ai_score} />
                      {result.verdict !== "pending" && result.total_tests > 0 && (
                        <span className="text-xs text-stone-500">
                          {result.passed_tests}/{result.total_tests} tests passed
                        </span>
                      )}
                      {result.runtime_ms !== null && result.runtime_ms !== undefined && result.verdict !== "pending" && (
                        <span className="text-xs text-stone-500">
                          {result.runtime_ms} ms • {Math.round((result.memory_kb || 0) / 1024)} MB
                        </span>
                      )}
                    </div>
                    {result.judge_message && (
                      <pre className="m-0 mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-stone-900 p-3 font-mono text-xs text-stone-100">
                        {result.judge_message}
                      </pre>
                    )}
                    {result.verdict === "internal_error" && (
                      <p className="m-0 mt-2 text-xs text-stone-500">This is a problem on our side, not in your code. Try submitting again in a moment.</p>
                    )}
                  </div>
                )}
              </Card>

              <Card title="My submissions" subtitle="Latest 20 for this problem">
                {history.length === 0 ? (
                  <Empty>No submissions yet.</Empty>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                      <tbody>
                        {history.map((s) => (
                          <tr key={s.submission_id} className="border-t border-orange-50 first:border-0">
                            <td className="py-2 text-xs text-stone-500">{formatDateTime(s.submitted_at)}</td>
                            <td className="py-2">{s.language}</td>
                            <td className="py-2"><VerdictBadge verdict={s.verdict} failedTest={s.failed_test} blocked={s.is_blocked} aiScore={s.ai_score} /></td>
                            <td className="py-2 text-right text-xs text-stone-500">{s.runtime_ms === null ? "" : `${s.runtime_ms} ms`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}