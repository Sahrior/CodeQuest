import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AdminLayout from "../Admin/Admin_Components/AdminLayout";
import { adminRequest } from "../Admin/Admin_Components/adminUtils";
import CompanyLayout from "../Company/Company_Components/CompanyLayout";
import { companyRequest } from "../Company/Company_Components/companyApi";

const scoreTone = (n) => (n >= 80 ? "bg-red-100 text-red-700" : n >= 50 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700");

function Score({ row }) {
  if (row.ai_score === null) return <span className="text-slate-400">—</span>;
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${scoreTone(Number(row.ai_score))}`}>
      {Number(row.ai_score).toFixed(1)}%
    </span>
  );
}

export default function ContestSubmissions({ role }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const isAdmin = role === "Admin";
  const request = isAdmin ? adminRequest : companyRequest;
  const Layout = isAdmin ? AdminLayout : CompanyLayout;
  const base = `/contests/${id}/submissions`;
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [problem, setProblem] = useState("");
  const [error, setError] = useState("");

  const run = useCallback((task) => {
    setError("");
    task().catch((err) => setError(err.message));
  }, []);
  const load = useCallback(() => run(async () => setData(await request(navigate, base))), [run, request, navigate, base]);
  useEffect(() => { load(); }, [load]);

  const view = (sid) => run(async () => setOpen((await request(navigate, `${base}/${sid}`)).submission));
  const setBlocked = (blocked) => run(async () => {
    await request(navigate, `${base}/${open.submission_id}/block`, { method: "POST", body: { blocked } });
    setOpen({ ...open, is_blocked: blocked });
    load();
  });

  const rows = data?.submissions || [];
  const problems = [...new Map(rows.map((r) => [r.problem_id, r.problem_name]))];
  const shown = rows.filter((r) => !problem || String(r.problem_id) === problem);
  const status = (r) => (r.is_blocked ? "Blocked" : r.is_flagged ? "Flagged" : "Counted");

  return (
    <Layout title={data ? `Submissions: ${data.contest.contest_name}` : "Submissions"}>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <Link to={isAdmin ? "/admin/contests" : "/company/contests"}>← Contests</Link>
        <select className="rounded-lg border border-slate-200 bg-white p-2" value={problem} onChange={(e) => setProblem(e.target.value)}>
          <option value="">All problems</option>
          {problems.map(([pid, name]) => <option key={pid} value={pid}>#{pid} {name}</option>)}
        </select>
        <button type="button" onClick={load}>Refresh</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {open && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <b>Submission #{open.submission_id}</b>
            <span>{open.student_name} · {open.problem_name} · {open.verdict.replaceAll("_", " ")}</span>
            <Score row={open} />
            <span className="ml-auto" />
            <button type="button" className={`rounded-lg px-3 py-1.5 font-semibold text-white ${open.is_blocked ? "bg-emerald-600" : "bg-red-600"}`} onClick={() => setBlocked(!open.is_blocked)}>
              {open.is_blocked ? "Unblock" : "Block"}
            </button>
            <button type="button" onClick={() => setOpen(null)}>Close</button>
          </div>
          <pre className="mt-3 max-h-[60vh] overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{open.code}</pre>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white p-3">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-slate-500">
              {["Submission ID", "Submitted by", "Problem ID", "Verdict", "AI likelihood", "Status", "Submission"].map((h) => <th key={h} className="p-2">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.submission_id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => view(r.submission_id)}>
                <td className="p-2">#{r.submission_id}</td>
                <td className="p-2">{r.student_name}</td>
                <td className="p-2">{r.problem_id}</td>
                <td className="p-2">{r.verdict.replaceAll("_", " ")}</td>
                <td className="p-2"><Score row={r} /></td>
                <td className="p-2">{status(r)}</td>
                <td className="p-2"><button type="button">View code</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && shown.length === 0 && <p className="p-2 text-sm text-slate-500">No submissions yet.</p>}
      </div>
    </Layout>
  );
}