import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Avatar, Card, Chips, Empty } from "../Student_Components/shared";
import {
  HiringBadge,
  StateBadge,
  VerdictBadge,
  btnGhost,
  btnSolid,
  formatCountdown,
  formatDateTime,
  formatDuration,
  studentRequest,
  useNow,
} from "../Student_Components/contestShared";

const TABS = ["Problems", "Standings", "My submissions"];

const STATUS_MARK = {
  solved: <span className="font-bold text-emerald-600">✓ Solved</span>,
  attempted: <span className="font-semibold text-amber-600">Tried</span>,
};

export default function ContestDetail() {
  const { contestId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Problems");
  const [standings, setStandings] = useState(null);
  const [mine, setMine] = useState(null);

  const [offset, setOffset] = useState(0); // server time minus browser time
  const now = useNow(offset);

  const load = useCallback(() => {
    studentRequest(navigate, `/contests/${contestId}`)
      .then((d) => {
        setOffset(new Date(d.server_now).getTime() - Date.now());
        setData(d);
      })
      .catch((err) => setError(err.message));
  }, [contestId, navigate]);

  useEffect(load, [load]);

  const contest = data?.contest;
  const startMs = contest ? new Date(contest.start_time).getTime() : 0;
  const endMs = contest ? new Date(contest.end_time).getTime() : 0;

  // the contest changes state by itself: reload once when the clock passes start/end
  const computedState = !contest ? null : now < startMs ? "upcoming" : now < endMs ? "live" : "ended";
  useEffect(() => {
    if (contest && computedState && computedState !== contest.state) load();
  }, [computedState, contest, load]);

  useEffect(() => {
    if (!contest || contest.state === "upcoming") return;

    if (tab === "Standings") {
      studentRequest(navigate, `/contests/${contestId}/standings`).then(setStandings).catch((err) => setError(err.message));
    }
    if (tab === "My submissions") {
      studentRequest(navigate, `/contests/${contestId}/my-submissions`).then((d) => setMine(d.submissions)).catch((err) => setError(err.message));
    }
  }, [tab, contest, contestId, navigate]);

  const register = async () => {
    try {
      await studentRequest(navigate, `/contests/${contestId}/register`, { method: "POST" });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-orange-50 text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <Link to="/student/compete" className="text-sm font-medium text-orange-600 no-underline hover:underline">
          ← All contests
        </Link>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!data && !error && <p className="text-sm text-stone-500">Loading contest...</p>}

        {contest && (
          <>
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="m-0 text-2xl font-bold">{contest.contest_name}</h1>
                    <StateBadge state={contest.state} />
                    {Boolean(contest.is_job_contest) && <HiringBadge company={contest.company_name} />}
                  </div>
                  <p className="m-0 mt-1 text-sm text-stone-500">
                    {formatDateTime(contest.start_time)} • {formatDuration(contest.duration_min)} •{" "}
                    {contest.is_rated ? "Rated" : "Unrated"} • {contest.participants.toLocaleString()} registered
                  </p>
                </div>

                <div className="text-right">
                  {contest.state === "upcoming" && (
                    <>
                      <div className="text-xs text-stone-500">Starts in</div>
                      <div className="text-2xl font-bold tabular-nums text-sky-700">{formatCountdown(startMs - now)}</div>
                    </>
                  )}
                  {contest.state === "live" && (
                    <>
                      <div className="text-xs text-stone-500">Time left</div>
                      <div className="text-2xl font-bold tabular-nums text-emerald-700">{formatCountdown(endMs - now)}</div>
                    </>
                  )}
                  {contest.state !== "ended" && !data.registered && Boolean(contest.is_job_contest) &&
                    (contest.applications_open ? (
                      <Link to={`/student/jobs/${contest.job_id}`} className={`${btnSolid} mt-2`}>
                        Register
                      </Link>
                    ) : (
                      <div className="mt-2 text-sm text-stone-500">Applications closed</div>
                    ))}
                  {contest.state !== "ended" && !data.registered && !contest.is_job_contest && (
                    <button type="button" className={`${btnSolid} mt-2`} onClick={register}>
                      Register
                    </button>
                  )}
                  {contest.state !== "ended" && data.registered && <div className="mt-1 text-sm font-semibold text-emerald-600">You are registered ✓</div>}
                </div>
              </div>
            </Card>

            {contest.state === "upcoming" && (
              <Card>
                <Empty>The problems are shown when the contest starts. {data.registered ? "You are registered, see you then!" : contest.is_job_contest ? "Apply to the job to take part." : "Register to take part."}</Empty>
              </Card>
            )}

            {contest.state === "live" && !data.registered && (
              <Card>
                <Empty>Register for this contest to see the problems and submit solutions.</Empty>
              </Card>
            )}

            {(contest.state === "ended" || (contest.state === "live" && data.registered)) && (
              <>
                <div className="flex gap-1 border-b border-orange-200">
                  {TABS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setTab(name)}
                      className={`cursor-pointer border-0 border-b-2 bg-transparent px-4 py-2 text-sm font-semibold ${
                        tab === name ? "border-orange-500 text-orange-600" : "border-transparent text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>

                {tab === "Problems" && (
                  <Card>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="text-xs text-stone-500">
                            <th className="w-12 py-2 font-medium">#</th>
                            <th className="py-2 font-medium">Problem</th>
                            <th className="py-2 font-medium">Points</th>
                            <th className="py-2 font-medium">Solved by</th>
                            <th className="py-2 font-medium">You</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.problems.map((p) => (
                            <tr key={p.problem_id} className={`border-t border-orange-50 ${p.status === "solved" ? "bg-emerald-50/50" : ""}`}>
                              <td className="py-3 font-bold text-orange-600">{p.label}</td>
                              <td className="py-3 pr-3">
                                <Link
                                  to={contest.state === "ended" ? `/student/problems/${p.problem_id}` : `/student/compete/${contest.contest_id}/problem/${p.problem_id}`}
                                  className="font-medium text-stone-900 no-underline hover:text-orange-600"
                                >
                                  {p.problem_name}
                                </Link>
                                {p.tags.length > 0 && <div className="mt-1"><Chips items={p.tags} tone="bg-orange-100 text-orange-700" /></div>}
                              </td>
                              <td className="py-3">{p.points}</td>
                              <td className="py-3">{p.solved_by}</td>
                              <td className="py-3">{STATUS_MARK[p.status] || <span className="text-stone-400">—</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {contest.state === "ended" && (
                      <p className="m-0 mt-3 text-xs text-stone-500">
                        This contest is over, so these problems are open in <Link to="/student/practice" className="text-orange-600">Practice</Link>.
                      </p>
                    )}
                  </Card>
                )}

                {tab === "Standings" && (
                  <Card>
                    {!standings ? (
                      <Empty>Loading standings...</Empty>
                    ) : standings.restricted ? (
                      <Empty>Standings of a hiring contest are visible to its applicants only.</Empty>
                    ) : standings.standings.length === 0 ? (
                      <Empty>No participants yet.</Empty>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="text-xs text-stone-500">
                              <th className="w-14 py-2 font-medium">Rank</th>
                              <th className="py-2 font-medium">Participant</th>
                              <th className="py-2 font-medium">Score</th>
                              <th className="py-2 font-medium">Solved</th>
                              <th className="py-2 font-medium">Last solve</th>
                            </tr>
                          </thead>
                          <tbody>
                            {standings.standings.map((s) => (
                              <tr key={s.student_id} className={`border-t border-orange-50 ${standings.me?.student_id === s.student_id ? "bg-orange-50" : ""}`}>
                                <td className="py-2.5 font-bold">{s.rank}</td>
                                <td className="py-2.5">
                                  <Link to={`/student/profile/${s.student_id}`} className="inline-flex items-center gap-2 text-stone-900 no-underline hover:text-orange-600">
                                    <Avatar name={s.name} src={s.profile_pic_url} size={28} />
                                    {s.name}
                                  </Link>
                                </td>
                                <td className="py-2.5 font-semibold">{s.score}</td>
                                <td className="py-2.5">{s.solved}</td>
                                <td className="py-2.5 text-stone-500">{s.last_solve_min === null ? "—" : `${s.last_solve_min} min`}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {standings.me && standings.me.rank > standings.standings.length && (
                          <p className="m-0 mt-3 text-sm text-stone-600">Your rank: {standings.me.rank} ({standings.me.score} points)</p>
                        )}
                      </div>
                    )}
                  </Card>
                )}

                {tab === "My submissions" && (
                  <Card>
                    {!mine ? (
                      <Empty>Loading...</Empty>
                    ) : mine.length === 0 ? (
                      <Empty>You have not submitted anything in this contest.</Empty>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="text-xs text-stone-500">
                              <th className="py-2 font-medium">When</th>
                              <th className="py-2 font-medium">Problem</th>
                              <th className="py-2 font-medium">Language</th>
                              <th className="py-2 font-medium">Verdict</th>
                              <th className="py-2 font-medium">Time</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mine.map((s) => (
                              <tr key={s.submission_id} className="border-t border-orange-50">
                                <td className="py-2.5 text-stone-500">{formatDateTime(s.submitted_at)}</td>
                                <td className="py-2.5">
                                  <span className="font-bold text-orange-600">{s.label}</span> {s.problem_name}
                                </td>
                                <td className="py-2.5">{s.language}</td>
                                <td className="py-2.5"><VerdictBadge verdict={s.verdict} failedTest={s.failed_test} blocked={s.is_blocked} aiScore={s.ai_score} /></td>
                                <td className="py-2.5">{s.runtime_ms === null ? "—" : `${s.runtime_ms} ms`}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>
                )}
              </>
            )}

            {contest.state === "ended" && (
              <div className="text-center">
                <Link to="/student/practice" className={btnGhost}>
                  Go to Practice
                </Link>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}