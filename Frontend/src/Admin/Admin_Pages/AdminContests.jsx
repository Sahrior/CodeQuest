import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdminLayout from "../Admin_Components/AdminLayout";
import { Modal, Toast } from "../Admin_Components/adminShared";
import {
  adminRequest,
  btnDanger,
  btnOutline,
  btnPrimary,
  cardCls,
  useNoticeTimeout,
} from "../Admin_Components/adminUtils";

const STATE_STYLES = {
  live: "bg-emerald-100 text-emerald-700",
  upcoming: "bg-sky-100 text-sky-700",
  ended: "bg-slate-100 text-slate-600",
  draft: "bg-amber-100 text-amber-700",
};

const DIFF_STYLES = { Easy: "text-emerald-600", Medium: "text-amber-600", Hard: "text-red-600" };

const formatWhen = (value) =>
  new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

const formatDuration = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ");
};

const smallBtn = "cursor-pointer rounded-lg border-0 px-3.5 py-1.5 text-xs font-semibold text-white no-underline";

function StatCard({ label, value, tone = "text-slate-900" }) {
  return (
    <div className={`${cardCls} px-5 py-4`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-extrabold ${tone}`}>{Number(value).toLocaleString()}</div>
    </div>
  );
}

function StatsModal({ contestId, onClose }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest(navigate, `/contests/${contestId}/stats`).then(setData).catch((err) => setError(err.message));
  }, [contestId, navigate]);

  return (
    <Modal title={data ? data.contest.contest_name : "Contest stats"} onClose={onClose} wide>
      {error && <p className="m-0 text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="m-0 text-sm text-slate-500">Loading...</p>}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Participants", data.totals.participants],
              ["Submissions", data.totals.submissions],
              ["Accepted", data.totals.accepted],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-500">{label}</div>
                <div className="text-xl font-bold text-slate-900">{value}</div>
              </div>
            ))}
          </div>

          <div>
            <h3 className="m-0 mb-2 text-sm font-bold text-slate-900">Problems</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                <thead>
                  <tr className="text-xs text-slate-500">
                    <th className="py-2 font-medium">#</th>
                    <th className="py-2 font-medium">Title</th>
                    <th className="py-2 font-medium">Points</th>
                    <th className="py-2 font-medium">Attempts</th>
                    <th className="py-2 font-medium">Solved by</th>
                  </tr>
                </thead>
                <tbody>
                  {data.problems.map((p) => (
                    <tr key={p.problem_id} className="border-t border-slate-100">
                      <td className="py-2 font-bold text-orange-600">{p.label}</td>
                      <td className="py-2">{p.problem_name}</td>
                      <td className="py-2">{p.points}</td>
                      <td className="py-2">{p.attempts}</td>
                      <td className="py-2">{p.solved_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="m-0 mb-2 text-sm font-bold text-slate-900">Top 10</h3>
              {data.top.length === 0 ? (
                <p className="m-0 text-sm text-slate-500">Nobody has joined yet.</p>
              ) : (
                <ol className="m-0 list-none space-y-1 p-0 text-sm">
                  {data.top.map((s) => (
                    <li key={s.student_id} className="flex justify-between gap-2">
                      <span className="truncate">
                        {s.rank}. {s.name}
                      </span>
                      <span className="font-semibold">{s.score}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div>
              <h3 className="m-0 mb-2 text-sm font-bold text-slate-900">Verdicts</h3>
              {data.verdicts.length === 0 ? (
                <p className="m-0 text-sm text-slate-500">No submissions yet.</p>
              ) : (
                <ul className="m-0 list-none space-y-1 p-0 text-sm">
                  {data.verdicts.map((v) => (
                    <li key={v.verdict} className="flex justify-between gap-2">
                      <span className="capitalize">{v.verdict.replace(/_/g, " ")}</span>
                      <span className="font-semibold">{v.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function AdminContests() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [statsId, setStatsId] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind: "end" | "delete", contest }
  const [busy, setBusy] = useState(false);

  useNoticeTimeout(notice, setNotice);

  const load = useCallback(() => {
    adminRequest(navigate, "/contests").then(setData).catch((err) => setError(err.message));
  }, [navigate]);

  useEffect(load, [load]);

  const runConfirmed = async () => {
    const { kind, contest } = confirm;
    setBusy(true);

    try {
      await adminRequest(
        navigate,
        kind === "end" ? `/contests/${contest.contest_id}/end` : `/contests/${contest.contest_id}`,
        { method: kind === "end" ? "POST" : "DELETE" }
      );
      setNotice({ type: "ok", text: kind === "end" ? "Contest ended. Its problems are now in practice." : "Contest deleted." });
      setConfirm(null);
      load();
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout title="Contest Management">
      <Toast notice={notice} />

      <div className="mb-5 flex justify-end">
        <Link to="/admin/contests/new" className={`${btnPrimary} no-underline`}>
          + Create Contest
        </Link>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {data && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total Contests" value={data.summary.total} />
            <StatCard label="Live Now" value={data.summary.live} tone="text-emerald-600" />
            <StatCard label="Participants" value={data.summary.participants} />
            <StatCard label="Flagged submissions" value={data.summary.flagged} tone="text-red-500" />
          </div>

          <div className={`${cardCls} p-5`}>
            <h2 className="m-0 mb-4 text-sm font-bold text-slate-900">All Contests</h2>

            {data.contests.length === 0 ? (
              <p className="m-0 py-10 text-center text-sm text-slate-500">No contests yet. Create the first one.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-500">
                      <th className="py-2.5 font-medium">Contest</th>
                      <th className="py-2.5 font-medium">Status</th>
                      <th className="py-2.5 font-medium">Difficulty</th>
                      <th className="py-2.5 font-medium">Participants</th>
                      <th className="py-2.5 font-medium">Submissions</th>
                      <th className="py-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.contests.map((c) => (
                      <tr key={c.contest_id} className="border-b border-slate-50 last:border-0">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900">{c.contest_name}</div>
                          <div className="text-xs text-slate-500">
                            {c.state === "ended" ? "Ended" : "Starts"}: {formatWhen(c.state === "ended" ? c.end_time : c.start_time)} •{" "}
                            {formatDuration(c.duration_min)} • {c.problem_count} problem{c.problem_count === 1 ? "" : "s"}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-block rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${STATE_STYLES[c.state]}`}>
                            {c.state}
                          </span>
                        </td>
                        <td className={`py-3 pr-3 font-medium ${DIFF_STYLES[c.difficulty] || "text-slate-400"}`}>{c.difficulty || "—"}</td>
                        <td className="py-3 pr-3">{c.state === "draft" || c.state === "upcoming" ? "—" : c.participants.toLocaleString()}</td>
                        <td className="py-3 pr-3">{c.state === "draft" || c.state === "upcoming" ? "—" : c.submissions.toLocaleString()}</td>
                        <td className="py-3">
                          <div className="flex justify-end gap-2">
                            {c.state === "live" && (
                              <>
                                <button type="button" className={`${smallBtn} bg-slate-500 hover:bg-slate-600`} onClick={() => setStatsId(c.contest_id)}>
                                  View
                                </button>
                                <button type="button" className={`${smallBtn} bg-red-500 hover:bg-red-600`} onClick={() => setConfirm({ kind: "end", contest: c })}>
                                  End
                                </button>
                              </>
                            )}
                            {c.state === "ended" && (
                              <button type="button" className={`${smallBtn} bg-slate-500 hover:bg-slate-600`} onClick={() => setStatsId(c.contest_id)}>
                                Stats
                              </button>
                            )}
                            {(c.state === "live" || c.state === "ended") && (
                              <Link to={`/admin/contests/${c.contest_id}/submissions`} className={`${smallBtn} bg-indigo-600 hover:bg-indigo-700`}>
                                Submissions
                              </Link>
                            )}
                            {c.editable && (
                              <>
                                <Link to={`/admin/contests/${c.contest_id}/edit`} className={`${smallBtn} bg-blue-600 hover:bg-blue-700`}>
                                  Edit
                                </Link>
                                <button type="button" className={`${smallBtn} bg-white !text-red-600 ring-1 ring-red-200 hover:bg-red-50`} onClick={() => setConfirm({ kind: "delete", contest: c })}>
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {!data && !error && <p className="text-sm text-slate-500">Loading contests...</p>}

      {statsId && <StatsModal contestId={statsId} onClose={() => setStatsId(null)} />}

      {confirm && (
        <Modal title={confirm.kind === "end" ? "End this contest now?" : "Delete this contest?"} onClose={() => setConfirm(null)}>
          <p className="m-0 text-sm leading-relaxed text-slate-600">
            {confirm.kind === "end"
              ? `"${confirm.contest.contest_name}" will stop right now, and its problems will move to the students' practice page.`
              : `"${confirm.contest.contest_name}" and all of its problems and test cases will be removed.`}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={btnOutline} onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className={btnDanger} onClick={runConfirmed} disabled={busy}>
              {busy ? "Working..." : confirm.kind === "end" ? "End contest" : "Delete"}
            </button>
          </div>
        </Modal>
      )}
    </AdminLayout>
  );
}