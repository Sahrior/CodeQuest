import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Card, Empty } from "../Student_Components/shared";
import {
  HiringBadge,
  StateBadge,
  btnGhost,
  btnSolid,
  formatCountdown,
  formatDateTime,
  formatDuration,
  studentRequest,
  useNow,
} from "../Student_Components/contestShared";

function ContestRow({ contest, now, onRegister, busy }) {
  const startMs = new Date(contest.start_time).getTime();
  const endMs = new Date(contest.end_time).getTime();

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 bg-white px-4 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/student/compete/${contest.contest_id}`} className="font-semibold text-stone-900 no-underline hover:text-orange-600">
            {contest.contest_name}
          </Link>
          <StateBadge state={contest.state} />
          {Boolean(contest.is_job_contest) && <HiringBadge company={contest.company_name} />}
          {!contest.is_rated && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">Unrated</span>}
        </div>
        <div className="mt-1 text-xs text-stone-500">
          {formatDateTime(contest.start_time)} • {formatDuration(contest.duration_min)} • {contest.problem_count} problems •{" "}
          {contest.participants.toLocaleString()} registered
          {contest.state === "ended" && contest.registered && ` • You solved ${contest.my_solved}/${contest.problem_count}`}
        </div>
      </div>

      <div className="flex items-center gap-3">
        {contest.state === "upcoming" && (
          <span className="text-sm font-semibold tabular-nums text-sky-700">starts in {formatCountdown(startMs - now)}</span>
        )}
        {contest.state === "live" && (
          <span className="text-sm font-semibold tabular-nums text-emerald-700">{formatCountdown(endMs - now)} left</span>
        )}

        {contest.state !== "ended" && !contest.registered && Boolean(contest.is_job_contest) && (
          // hiring contests are joined by applying to the job, so this leads to the job page
          contest.applications_open ? (
            <Link to={`/student/jobs/${contest.job_id}`} className={btnSolid}>
              Register
            </Link>
          ) : (
            <span className="text-sm text-stone-500">Applications closed</span>
          )
        )}
        {contest.state !== "ended" && !contest.registered && !contest.is_job_contest && (
          <button type="button" className={btnSolid} disabled={busy} onClick={() => onRegister(contest.contest_id)}>
            Register
          </button>
        )}
        {contest.state !== "ended" && contest.registered && (
          <Link to={`/student/compete/${contest.contest_id}`} className={contest.state === "live" ? btnSolid : btnGhost}>
            {contest.state === "live" ? "Enter contest" : "Registered ✓"}
          </Link>
        )}
        {contest.state === "ended" && (
          <Link to={`/student/compete/${contest.contest_id}`} className={btnGhost}>
            Results
          </Link>
        )}
      </div>
    </li>
  );
}

export default function Compete() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const now = useNow();

  const load = useCallback(() => {
    studentRequest(navigate, "/contests").then(setData).catch((err) => setError(err.message));
  }, [navigate]);

  useEffect(load, [load]);

  const register = async (contestId) => {
    setBusy(true);
    try {
      await studentRequest(navigate, `/contests/${contestId}/register`, { method: "POST" });
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const section = (title, subtitle, items, emptyText) => (
    <Card title={title} subtitle={subtitle}>
      {items.length === 0 ? (
        <Empty>{emptyText}</Empty>
      ) : (
        <ul className="m-0 list-none space-y-3 p-0">
          {items.map((c) => (
            <ContestRow key={c.contest_id} contest={c} now={now} onRegister={register} busy={busy} />
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="min-h-screen bg-orange-50 text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <div>
          <h1 className="m-0 text-2xl font-bold">Compete</h1>
          <p className="m-0 mt-1 text-sm text-stone-500">
            Join a contest, solve the problems and climb the standings. When a contest ends, its problems open in Practice.
          </p>
        </div>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!data && !error && <p className="text-sm text-stone-500">Loading contests...</p>}

        {data && (
          <>
            {data.live.length > 0 && section("Live now", "Running right now", data.live, "")}
            {section("Upcoming contests", "Register to get access to the problems when it starts", data.upcoming, "No upcoming contests right now. Check back soon.")}
            {section("Past contests", "Finished contests. Their problems are open for practice", data.past, "No finished contests yet.")}
          </>
        )}
      </main>
    </div>
  );
}