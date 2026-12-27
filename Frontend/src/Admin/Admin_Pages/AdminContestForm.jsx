import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AdminLayout from "../Admin_Components/AdminLayout";
import { Toast } from "../Admin_Components/adminShared";
import { adminRequest, btnOutline, btnPrimary, cardCls, useNoticeTimeout } from "../Admin_Components/adminUtils";
import Markdown from "../../components/Markdown";

const MAX_PROBLEMS = 26;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-100";
const monoCls = `${inputCls} font-mono text-[13px] leading-relaxed`;
const labelCls = "mb-1 block text-xs font-semibold text-slate-500";

const labelOf = (i) => String.fromCharCode(65 + i);
let keyCounter = 0;

const newTestcase = (is_sample = false) => ({ input_data: "", expected_output: "", is_sample, explanation: "" });

const newProblem = () => ({
  key: `new-${++keyCounter}`,
  problem_id: null,
  problem_name: "",
  tags: "",
  problem_rating: 800,
  points: 100,
  time_limit_ms: 1000,
  memory_limit_mb: 256,
  statement: "",
  input_format: "",
  output_format: "",
  constraints_text: "",
  editorial: "",
  testcases: [newTestcase(true)],
});

const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (value) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const defaultStart = () => {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  return toLocalInput(d);
};

function Field({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

// textarea + "upload .txt" button
function FileTextarea({ value, onChange, placeholder, onError, rows = 6 }) {
  const fileRef = useRef(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) return onError("That file is larger than 5 MB");

    try {
      onChange(await file.text());
    } catch {
      onError("Could not read that file");
    }
  };

  return (
    <div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        spellCheck={false}
        placeholder={placeholder}
        className={`${monoCls} resize-y`}
      />
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="cursor-pointer rounded-md border-0 bg-transparent p-0 font-semibold text-orange-600 hover:underline"
        >
          ⬆ Upload .txt file
        </button>
        <span>{value.length.toLocaleString()} chars</span>
      </div>
      <input ref={fileRef} type="file" accept=".txt,.in,.out,.ans,text/plain" className="hidden" onChange={onFile} />
    </div>
  );
}

// Companies reuse this editor: they pass their own layout, API helper and list page.
export default function AdminContestForm({
  Layout = AdminLayout,
  request = adminRequest,
  listPath = "/admin/contests",
  forCompany = false,
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [contest, setContest] = useState({ contest_name: "", start_local: defaultStart(), duration_min: 120, is_rated: true });
  const [problems, setProblems] = useState([newProblem()]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [preview, setPreview] = useState(false);

  useNoticeTimeout(notice, setNotice);

  useEffect(() => {
    if (!editing) return;

    request(navigate, `/contests/${id}`)
      .then((data) => {
        if (!data.contest.editable) {
          setLoadError("This contest is live or finished, so it can no longer be edited.");
          return;
        }

        setContest({
          contest_name: data.contest.contest_name,
          start_local: toLocalInput(data.contest.start_time),
          duration_min: Math.round((new Date(data.contest.end_time) - new Date(data.contest.start_time)) / 60000),
          is_rated: Boolean(data.contest.is_rated),
        });
        setProblems(
          data.problems.length
            ? data.problems.map((p) => ({ ...p, key: `db-${p.problem_id}`, tags: p.tags.join(", ") }))
            : [newProblem()]
        );
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, [editing, id, navigate, request]);

  const problem = problems[active] || problems[0];
  const setContestField = (field, value) => setContest((c) => ({ ...c, [field]: value }));
  const setProblemField = (field, value) =>
    setProblems((list) => list.map((p, i) => (i === active ? { ...p, [field]: value } : p)));
  const setTestcaseField = (index, field, value) =>
    setProblemField(
      "testcases",
      problem.testcases.map((t, i) => (i === index ? { ...t, [field]: value } : t))
    );

  const addProblem = () => {
    if (problems.length >= MAX_PROBLEMS) return setNotice({ type: "error", text: `A contest can have at most ${MAX_PROBLEMS} problems` });
    setProblems((list) => [...list, newProblem()]);
    setActive(problems.length);
    setPreview(false);
  };

  const removeProblem = (index) => {
    if (!window.confirm(`Remove Problem ${labelOf(index)}? Its test cases are deleted when you save.`)) return;
    const next = problems.filter((_, i) => i !== index);
    setProblems(next.length ? next : [newProblem()]);
    setActive(Math.min(active, Math.max(next.length - 1, 0)));
  };

  const readiness = useMemo(
    () =>
      problems.map((p) => {
        const missing = [];
        if (!p.problem_name.trim()) missing.push("title");
        if (!p.statement.trim()) missing.push("statement");
        if (!p.input_format.trim()) missing.push("input format");
        if (!p.output_format.trim()) missing.push("output format");
        if (!p.testcases.some((t) => t.is_sample)) missing.push("a sample test");
        if (p.testcases.some((t) => !t.expected_output.trim())) missing.push("expected output");
        return missing;
      }),
    [problems]
  );

  const save = async (publish) => {
    setSaving(true);

    try {
      const start = new Date(contest.start_local);

      await request(navigate, editing ? `/contests/${id}` : "/contests", {
        method: editing ? "PUT" : "POST",
        body: {
          publish,
          contest_name: contest.contest_name,
          start_time: Number.isNaN(start.getTime()) ? "" : start.toISOString(),
          duration_min: Number(contest.duration_min),
          is_rated: contest.is_rated,
          problems: problems.map((p) => ({
            problem_id: p.problem_id,
            problem_name: p.problem_name,
            tags: p.tags,
            problem_rating: p.problem_rating,
            points: p.points,
            time_limit_ms: p.time_limit_ms,
            memory_limit_mb: p.memory_limit_mb,
            statement: p.statement,
            input_format: p.input_format,
            output_format: p.output_format,
            constraints_text: p.constraints_text,
            editorial: p.editorial,
            testcases: p.testcases,
          })),
        },
      });

      navigate(listPath);
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading || loadError) {
    return (
      <Layout title="Create Contest">
        <p className={`text-sm ${loadError ? "text-red-600" : "text-slate-500"}`}>{loadError || "Loading contest..."}</p>
        {loadError && (
          <Link to={listPath} className={`${btnOutline} mt-3 no-underline`}>
            ← Back
          </Link>
        )}
      </Layout>
    );
  }

  const onFileError = (text) => setNotice({ type: "error", text });

  return (
    <Layout title={editing ? "Edit Contest" : "Create Contest"}>
      <Toast notice={notice} />

      <div className="mb-4">
        <Link to={listPath} className={`${btnOutline} no-underline`}>
          ← Back
        </Link>
      </div>

      <div className="space-y-5">
        {/* Contest information */}
        <section className={`${cardCls} p-5`}>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="m-0 text-sm font-bold text-slate-900">Contest Information</h2>
            <span className="text-[11px] text-slate-400">{forCompany ? "Students join by applying to the job you attach it to. Problems open in Practice after it ends" : "Visible to all students once published"}</span>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
            <div className="grid gap-4 sm:grid-cols-[2fr_1.3fr_1fr]">
              <Field label="Contest Name">
                <input className={inputCls} value={contest.contest_name} placeholder="Weekly Contest #213" maxLength={200} onChange={(e) => setContestField("contest_name", e.target.value)} />
              </Field>
              <Field label="Start Time">
                <input type="datetime-local" className={inputCls} value={contest.start_local} onChange={(e) => setContestField("start_local", e.target.value)} />
              </Field>
              <Field label="Duration (min)">
                <input type="number" min={5} max={10080} className={inputCls} value={contest.duration_min} onChange={(e) => setContestField("duration_min", e.target.value)} />
              </Field>
              {!forCompany && (
                <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-3">
                  <input type="checkbox" checked={contest.is_rated} onChange={(e) => setContestField("is_rated", e.target.checked)} className="h-4 w-4 accent-orange-500" />
                  Rated contest (affects students' contest rating)
                </label>
              )}
            </div>

            <div className="flex gap-2 lg:w-44 lg:flex-col">
              <button type="button" className={`${btnOutline} flex-1`} disabled={saving} onClick={() => save(false)}>
                Save Draft
              </button>
              <button type="button" className={`${btnPrimary} flex-1`} disabled={saving} onClick={() => save(true)}>
                {saving ? "Saving..." : "Publish Contest"}
              </button>
            </div>
          </div>
        </section>

        {/* Problem list */}
        <section className={`${cardCls} p-5`}>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="m-0 text-sm font-bold text-slate-900">Problems</h2>
            <span className="text-[11px] text-slate-400">Ordered automatically (A, B, C…)</span>
          </div>

          <div className="space-y-2">
            {problems.map((p, i) => (
              <div
                key={p.key}
                className={`flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-sm ${
                  i === active ? "bg-orange-50 ring-1 ring-orange-200" : "bg-slate-50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActive(i);
                    setPreview(false);
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-sm text-slate-800"
                >
                  <span className="font-bold text-orange-600">Problem {labelOf(i)}</span>
                  <span className="truncate">— {p.problem_name || "Untitled"}</span>
                  {readiness[i].length > 0 && <span className="shrink-0 text-[11px] text-amber-600">incomplete</span>}
                </button>
                <div className="flex shrink-0 gap-3 text-xs">
                  <button type="button" onClick={() => setActive(i)} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-slate-500 hover:text-slate-800">
                    ✎ Edit
                  </button>
                  <button type="button" onClick={() => removeProblem(i)} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-red-500 hover:text-red-700">
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button type="button" className={`${btnPrimary} mt-3`} onClick={addProblem}>
            + Add Problem
          </button>
        </section>

        {/* Problem editor */}
        <section className={`${cardCls} p-5`}>
          <div className="mb-4 flex items-center gap-2">
            <h2 className="m-0 text-sm font-bold text-slate-900">Editing Problem {labelOf(active)}</h2>
            <span className="text-[11px] text-slate-400">{problem.problem_id ? "Saved" : "Draft"}</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Title">
              <input className={inputCls} value={problem.problem_name} placeholder="Binary Search on Answer" maxLength={200} onChange={(e) => setProblemField("problem_name", e.target.value)} />
            </Field>
            <Field label="Tags (comma separated)">
              <input className={inputCls} value={problem.tags} placeholder="binary-search, greedy" onChange={(e) => setProblemField("tags", e.target.value)} />
            </Field>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            <Field label="Points">
              <input type="number" min={1} className={inputCls} value={problem.points} onChange={(e) => setProblemField("points", e.target.value)} />
            </Field>
            <Field label="Difficulty rating">
              <input type="number" min={800} max={3500} step={100} className={inputCls} value={problem.problem_rating} onChange={(e) => setProblemField("problem_rating", e.target.value)} />
            </Field>
            <Field label="Time limit (ms)">
              <input type="number" min={100} max={15000} step={100} className={inputCls} value={problem.time_limit_ms} onChange={(e) => setProblemField("time_limit_ms", e.target.value)} />
            </Field>
            <Field label="Memory limit (MB)">
              <input type="number" min={16} max={512} className={inputCls} value={problem.memory_limit_mb} onChange={(e) => setProblemField("memory_limit_mb", e.target.value)} />
            </Field>
          </div>

          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between">
              <span className={labelCls}>Problem statement (Markdown, use $n$ for math)</span>
              <button type="button" onClick={() => setPreview((v) => !v)} className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-orange-600 hover:underline">
                {preview ? "Edit" : "Preview"}
              </button>
            </div>
            {preview ? (
              <div className="min-h-[140px] rounded-lg border border-slate-200 bg-white p-4">
                <Markdown>{problem.statement || "_Nothing to preview yet_"}</Markdown>
              </div>
            ) : (
              <textarea className={`${inputCls} min-h-[140px] resize-y`} rows={7} value={problem.statement} placeholder="Write the full problem statement…" onChange={(e) => setProblemField("statement", e.target.value)} />
            )}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field label="Input format">
              <textarea className={`${inputCls} resize-y`} rows={4} value={problem.input_format} placeholder="The first line contains an integer $n$ …" onChange={(e) => setProblemField("input_format", e.target.value)} />
            </Field>
            <Field label="Output format">
              <textarea className={`${inputCls} resize-y`} rows={4} value={problem.output_format} placeholder="Print a single integer — the answer." onChange={(e) => setProblemField("output_format", e.target.value)} />
            </Field>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field label="Constraints (optional)">
              <textarea className={`${inputCls} resize-y`} rows={3} value={problem.constraints_text} placeholder="1 ≤ n ≤ 2·10^5" onChange={(e) => setProblemField("constraints_text", e.target.value)} />
            </Field>
            <Field label="Editorial (optional, shown after the contest)">
              <textarea className={`${inputCls} resize-y`} rows={3} value={problem.editorial} placeholder="Idea of the solution…" onChange={(e) => setProblemField("editorial", e.target.value)} />
            </Field>
          </div>
        </section>

        {/* Test cases */}
        <section className={`${cardCls} p-5`}>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-sm font-bold text-slate-900">Test cases — Problem {labelOf(active)}</h2>
            <button type="button" className={btnOutline} onClick={() => setProblemField("testcases", [...problem.testcases, newTestcase(false)])}>
              + Add test case
            </button>
          </div>
          <p className="m-0 mb-4 text-xs text-slate-500">
            Sample tests are shown to students in the statement (like Codeforces examples). Hidden tests are only used for judging.
            Judging compares output token by token, so extra spaces or blank lines do not matter. Samples are judged first.
          </p>

          <div className="space-y-4">
            {problem.testcases.map((t, index) => (
              <div key={index} className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-800">Test {index + 1}</span>
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <input type="checkbox" checked={t.is_sample} onChange={(e) => setTestcaseField(index, "is_sample", e.target.checked)} className="h-4 w-4 accent-orange-500" />
                      Sample (visible to students)
                    </label>
                    <button
                      type="button"
                      onClick={() => setProblemField("testcases", problem.testcases.filter((_, i) => i !== index))}
                      className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-red-500 hover:text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <span className={labelCls}>Input</span>
                    <FileTextarea value={t.input_data} onChange={(v) => setTestcaseField(index, "input_data", v)} placeholder="Upload .txt or paste input" onError={onFileError} />
                  </div>
                  <div>
                    <span className={labelCls}>Expected output</span>
                    <FileTextarea value={t.expected_output} onChange={(v) => setTestcaseField(index, "expected_output", v)} placeholder="Upload expected output" onError={onFileError} />
                  </div>
                </div>

                {t.is_sample && (
                  <Field label="Explanation shown under this sample (optional)" className="mt-3">
                    <input className={inputCls} value={t.explanation} onChange={(e) => setTestcaseField(index, "explanation", e.target.value)} />
                  </Field>
                )}
              </div>
            ))}

            {problem.testcases.length === 0 && <p className="m-0 text-sm text-slate-500">No test cases yet.</p>}
          </div>
        </section>
      </div>
    </Layout>
  );
}