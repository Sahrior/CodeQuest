import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import trophy from "./trophy.png";
import StudentNav from "../Student_Components/StudentNav";
import { Empty } from "../Student_Components/shared";
import {
  HiringBadge,
  StateBadge,
  formatCountdown,
  formatDateTime,
  formatDuration,
  studentRequest,
  useNow,
} from "../Student_Components/contestShared";

const solid =
  "inline-block rounded-md bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white no-underline hover:bg-orange-700 disabled:opacity-60";
const outline =
  "inline-block rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 no-underline hover:border-orange-600 hover:text-orange-600 disabled:opacity-60";

const ICONS = {
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5m8-5v5",
  briefcase: "M3 8h18v12H3zM9 8V5h6v3M3 13h18",
  search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Zm5-2 4 4",
};

function Icon({ name, className = "h-5 w-5" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}

// One place for the register / enter / results button, used by the banner and the rows
function ContestAction({ contest, onRegister, busy, className }) {
  const page = `/student/compete/${contest.contest_id}`;

  if (contest.state === "ended") return <Link to={page} className={className}>Results</Link>;
  if (contest.registered) {
    return <Link to={page} className={className}>{contest.state === "live" ? "Enter contest" : "Registered"}</Link>;
  }
  if (contest.is_job_contest) {
    // hiring contests are joined by applying to the job, so this leads to the job page
    return contest.applications_open ? (
      <Link to={`/student/jobs/${contest.job_id}`} className={className}>Register</Link>
    ) : (
      <span className="text-sm text-stone-400">Applications closed</span>
    );
  }
  return (
    <button type="button" className={`${className} cursor-pointer`} disabled={busy} onClick={() => onRegister(contest.contest_id)}>
      Register
    </button>
  );
}

function Countdown({ ms }) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const parts = [
    ["Days", Math.floor(total / 86400)],
    ["Hours", Math.floor(total / 3600) % 24],
    ["Mins", Math.floor(total / 60) % 60],
    ["Secs", total % 60],
  ];

  return (
    <div className="flex gap-2 sm:gap-3">
      {parts.map(([label, value]) => (
        <div key={label} className="text-center">
          <div className="min-w-14 rounded-md border border-white/10 bg-white/5 px-2 py-3 text-2xl font-semibold tabular-nums text-white sm:min-w-16">
            {String(value).padStart(2, "0")}
          </div>
          <div className="mt-2 text-xs text-stone-400">{label}</div>
        </div>
      ))}
    </div>
  );
}

function FeaturedContest({ contest, now, onRegister, busy }) {
  const live = contest.state === "live";
  const target = new Date(live ? contest.end_time : contest.start_time).getTime();

  return (
    <section className="relative rounded-xl md:mt-16 bg-gradient-to-br from-stone-900 to-stone-800 p-6 text-white md:p-8">

      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0 max-w-md">
          <span className="text-sm font-medium text-orange-400">
            {live ? "Live now" : "Featured event"}
          </span>
          <h2 className="m-0 mt-2 text-2xl font-semibold md:text-3xl">{contest.contest_name}</h2>
          <p className="m-0 mt-2 text-sm text-stone-400">
            {contest.is_job_contest
              ? `Hiring contest by ${contest.company_name}. Solve the problems and get noticed.`
              : `Join ${contest.participants.toLocaleString()} registered ${contest.participants === 1 ? "coder" : "coders"} and compete in real time.`}
          </p>

          <dl className="m-0 mt-5 flex gap-8">
            <div>
              <dt className="text-xs text-stone-400">Problems</dt>
              <dd className="m-0 mt-1 font-semibold">{contest.problem_count}</dd>
            </div>
            <div className="border-l border-white/10 pl-8">
              <dt className="text-xs text-stone-400">Duration</dt>
              <dd className="m-0 mt-1 font-semibold">{formatDuration(contest.duration_min)}</dd>
            </div>
          </dl>

          <div className="mt-6">
            <ContestAction contest={contest} onRegister={onRegister} busy={busy} className={solid} />
          </div>
        </div>

        <div className="relative">
          <img src={trophy} alt="" className="pointer-events-none absolute bottom-full left-1/2 mb-2 hidden h-48 w-auto max-w-none -translate-x-1/2 drop-shadow-xl min-[1200px]:block" />
          <p className="m-0 mb-3 text-center text-sm font-semibold text-stone-300">{live ? "Ends in" : "Starts in"}</p>
          <Countdown ms={target - now} />
        </div>
      </div>
    </section>
  );
}

function ContestRow({ contest, now, onRegister, busy }) {
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-lg border border-stone-200 bg-white p-4 hover:border-stone-300">
      <div aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-md bg-stone-100 text-stone-600">
        <Icon name={contest.is_job_contest ? "briefcase" : "calendar"} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/student/compete/${contest.contest_id}`} className="text-base font-semibold text-stone-900 no-underline hover:text-orange-600">
            {contest.contest_name}
          </Link>
          {contest.state === "live" && <StateBadge state={contest.state} />}
          {Boolean(contest.is_job_contest) && <HiringBadge company={contest.company_name} />}
          {!contest.is_rated && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">Unrated</span>}
        </div>
        <div className="mt-1 text-xs text-stone-500">{formatDateTime(contest.start_time)}</div>
        <div className="text-xs text-stone-500">
          {contest.participants.toLocaleString()} joined, {contest.problem_count} problems
          {contest.state === "ended" && contest.registered && `, you solved ${contest.my_solved}/${contest.problem_count}`}
        </div>
        {contest.state === "live" && (
          <div className="text-xs font-semibold tabular-nums text-emerald-700">
            {formatCountdown(new Date(contest.end_time).getTime() - now)} left
          </div>
        )}
      </div>

      <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">
        {formatDuration(contest.duration_min)}
      </span>
      <ContestAction contest={contest} onRegister={onRegister} busy={busy} className={outline} />
    </li>
  );
}

function RecentContests({ contests = [], onViewAll }) {
  if (contests.length === 0) return null;

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="m-0 text-sm font-semibold text-stone-600">Recent contests</h3>
        <button type="button" onClick={onViewAll} className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-orange-600">
          View all
        </button>
      </div>
      <ul className="m-0 mt-2 list-none divide-y divide-stone-100 p-0">
        {contests.slice(0, 4).map((c) => (
          <li key={c.contest_id}>
            <Link to={`/student/compete/${c.contest_id}`} className="flex items-center justify-between gap-2 py-2.5 text-stone-900 no-underline hover:text-orange-600">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{c.contest_name}</span>
                <span className="block text-xs text-stone-400">{formatDateTime(c.start_time)}</span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-orange-600">Results</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PracticeCard() {
  return (
    <Link to="/student/practice" className="relative block overflow-hidden rounded-lg bg-gradient-to-br from-orange-600 to-[#7c2d12] p-5 text-white no-underline">
      <div aria-hidden="true" className="absolute -bottom-6 -right-3 font-semibold text-white/15 text-8xl">{"</>"}</div>
      <h3 className="m-0 text-base font-semibold">Warm up before the round</h3>
      <p className="m-0 mt-1 text-sm text-orange-100">Solve problems from finished contests.</p>
      <span className="mt-4 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-orange-700">Start practising</span>
    </Link>
  );
}

// Reads data.progress: { rating, change, global_rank, top_percent, history: [ratings] }
function ProgressCard({ progress }) {
  const history = progress?.history?.slice(-6) ?? [];
  const max = Math.max(...history, 1);

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <h3 className="m-0 text-sm font-semibold text-stone-600">My progress</h3>
      {!progress ? (
        <p className="m-0 mt-2 text-sm text-stone-500">Your rating appears here after your first rated contest.</p>
      ) : (
        <>
          <div className="mt-1 text-3xl font-semibold">{progress.rating.toLocaleString()}</div>
          <div className="text-xs font-semibold text-orange-600">
            {progress.change >= 0 ? "↑ +" : "↓ "}{progress.change} from last contest
          </div>
          <div className="mt-3 flex h-10 items-end gap-1.5">
            {history.map((value, i) => (
              <div
                key={i}
                className={`flex-1 rounded-sm ${i === history.length - 1 ? "bg-orange-600" : "bg-orange-200"}`}
                style={{ height: `${(value / max) * 100}%` }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-stone-500">
            <span>Global rank: {progress.global_rank?.toLocaleString() ?? "-"}</span>
            {progress.top_percent != null && <span className="font-semibold text-orange-600">Top {progress.top_percent}%</span>}
          </div>
        </>
      )}
    </section>
  );
}

// Reads data.leaderboard: [{ username, rating }]
function Leaderboard({ users = [] }) {
  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <h3 className="m-0 text-sm font-semibold text-stone-600">Leaderboard</h3>
      {users.length === 0 ? (
        <p className="m-0 mt-2 text-sm text-stone-500">No rankings yet.</p>
      ) : (
        <ol className="m-0 mt-3 list-none space-y-3 p-0">
          {users.slice(0, 3).map((u, i) => (
            <li key={u.username} className="flex items-center gap-2 text-sm">
              <span className="w-3 text-stone-400">{i + 1}</span>
              <span className="grid h-7 w-7 place-items-center rounded-full bg-stone-200 text-[10px] font-semibold uppercase">
                {u.username.slice(0, 2)}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{u.username}</span>
              <span className="font-semibold text-orange-600">{u.rating.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function Compete() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("upcoming");
  const [query, setQuery] = useState("");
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

  const featured = data?.live[0] ?? data?.upcoming[0];
  const search = query.trim().toLowerCase();

  let list = [];
  if (data) {
    list = tab === "past" ? data.past : [...data.live, ...data.upcoming];
    if (search) list = list.filter((c) => c.contest_name.toLowerCase().includes(search));
    else list = list.filter((c) => tab === "past" || c.contest_id !== featured?.contest_id);
  }

  const emptyText = search
    ? "No contests match your search."
    : tab === "past"
      ? "No finished contests yet."
      : "No other upcoming contests right now.";

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <StudentNav />

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <main className="min-w-0 space-y-6">
          <div>
            <h1 className="m-0 text-3xl font-semibold">Contests</h1>
            <p className="m-0 mt-1 text-sm text-stone-500">
              Compete with others and improve your coding skills in real-time challenges.
            </p>
          </div>

          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {!data && !error && <p className="text-sm text-stone-500">Loading contests...</p>}

          {data && (
            <>
              {featured && <FeaturedContest contest={featured} now={now} onRegister={register} busy={busy} />}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-5">
                  {[["upcoming", "Upcoming contests"], ["past", "Past contests"]].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={tab === key}
                      onClick={() => setTab(key)}
                      className={`cursor-pointer border-0 border-b-2 border-solid bg-transparent px-0 py-1 text-sm font-semibold ${
                        tab === key ? "border-orange-600 text-orange-600" : "border-transparent text-stone-500"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-56">
                  <Icon name="search" className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search contests"
                    aria-label="Search contests"
                    className="w-full rounded-md border border-stone-200 bg-white py-2 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>

              {list.length === 0 ? (
                <Empty>{emptyText}</Empty>
              ) : (
                <ul className="m-0 list-none space-y-3 p-0">
                  {list.map((c) => (
                    <ContestRow key={c.contest_id} contest={c} now={now} onRegister={register} busy={busy} />
                  ))}
                </ul>
              )}
            </>
          )}
        </main>

        <aside className="space-y-5">
          <ProgressCard progress={data?.progress} />
          <Leaderboard users={data?.leaderboard} />
          <section className="rounded-lg border border-stone-200 bg-white p-4">
            <h3 className="m-0 text-sm font-semibold text-stone-600">Contest rules</h3>
            <ul className="m-0 mt-3 list-disc space-y-1 pl-4 text-xs text-stone-500">
              <li>Negative points for incorrect submissions.</li>
              <li>Ties are broken by finish time.</li>
              <li>Plagiarism results in a permanent ban.</li>
            </ul>
          </section>
          <RecentContests contests={data?.past} onViewAll={() => setTab("past")} />
          <PracticeCard />
        </aside>
      </div>
    </div>
  );
}