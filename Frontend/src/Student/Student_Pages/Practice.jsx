import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import trophy from "./trophy.png";
import StudentNav from "../Student_Components/StudentNav";
import { Empty } from "../Student_Components/shared";
import { formatDateTime, studentRequest } from "../Student_Components/contestShared";
import Leaderboard from "./Leaderboard";

const card = "rounded-xl border border-stone-200 bg-white p-4";
const pageBtn =
  "cursor-pointer rounded-full border-0 bg-stone-100 px-4 py-1.5 text-sm font-semibold text-stone-700 hover:text-orange-600 disabled:cursor-default disabled:opacity-40";

const pill = (active) =>
  `cursor-pointer rounded-full border-0 px-4 py-2 text-sm font-semibold capitalize ${
    active ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 hover:text-orange-600"
  }`;

function difficulty(rating) {
  if (rating < 1000) return ["Easy", "text-orange-400"];
  if (rating < 1300) return ["Med.", "text-orange-600"];
  return ["Hard", "text-orange-900"];
}

function ProgressRing({ solved, total }) {
  const percent = total ? (solved / total) * 100 : 0;

  return (
    <svg viewBox="0 0 36 36" className="h-24 w-24" role="img" aria-label={`${Math.round(percent)}% solved`}>
      <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="2.5" className="stroke-stone-100" />
      <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="2.5" strokeDasharray={`${percent} 100`} transform="rotate(-90 18 18)" className="stroke-orange-600" />
      <text x="18" y="20.5" textAnchor="middle" className="fill-stone-900 text-[7px] font-semibold">
        {Math.round(percent)}%
      </text>
    </svg>
  );
}

// tilted tiles for the contest banner
const TILES = Array.from({ length: 48 }, (_, i) => ({ x: (i % 8) * 22, y: Math.floor(i / 8) * 22, o: ((i * 7) % 10) / 12 + 0.08 }));

function Banners() {
  const base = "group relative block h-48 overflow-hidden rounded-xl p-6 text-white no-underline shadow-sm transition-shadow hover:shadow-lg";

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Link to="/student/compete" className={`${base} bg-[#1c120d]`}>
        <svg aria-hidden="true" viewBox="0 0 174 130" className="absolute -right-6 -top-2 h-56 w-72 -rotate-[18deg] skew-x-12 fill-orange-500">
          {TILES.map((t, i) => (
            <rect key={i} x={t.x} y={t.y} width="17" height="17" rx="3" opacity={t.o} />
          ))}
        </svg>
        <img src={trophy} alt="" className="absolute bottom-3 right-5 h-32 w-auto drop-shadow-2xl transition-transform group-hover:-translate-y-1" />
        <div className="relative">
          <div className="text-3xl font-semibold text-orange-400">Weekly contests</div>
          <div className="mt-1 text-sm text-stone-300">Compete live and raise your rating</div>
          <span className="mt-8 inline-block rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold">View contests</span>
        </div>
      </Link>

      <Link to="/student/jobs" className={`${base} bg-gradient-to-br from-[#2b1d5c] via-[#1d1b4b] to-[#0f1029]`}>
        <div aria-hidden="true" className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-orange-500/30 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-6 right-4 w-44 rotate-[-8deg] rounded-xl border border-white/20 bg-[#0f1029] p-3 shadow-2xl transition-transform group-hover:-translate-y-1">
          <div className="mb-3 flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-violet-400" />
          </div>
          {["w-3/4 bg-violet-400", "ml-3 w-1/2 bg-orange-400", "ml-6 w-2/3 bg-sky-400", "ml-6 w-1/3 bg-rose-400", "ml-3 w-1/2 bg-amber-300", "w-1/4 bg-violet-400", "w-2/3 bg-sky-400"].map((line, i) => (
            <div key={i} className={`mb-2 h-1.5 rounded-full ${line}`} />
          ))}
        </div>
        <div className="relative max-w-[60%]">
          <div className="text-3xl font-semibold">Hiring contests</div>
          <div className="mt-1 text-sm text-indigo-200">Solve problems and get shortlisted</div>
          <span className="mt-4 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-[#1d1b4b]">Browse jobs</span>
        </div>
      </Link>
    </div>
  );
}

export default function Practice() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ search: "", tag: "", status: "all" });
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [allTags, setAllTags] = useState(false);
  const [stats, setStats] = useState(null);
  const [upcoming, setUpcoming] = useState([]);
  const [daily, setDaily] = useState(null);

  // wait for the student to stop typing before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }));
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), status: filters.status });
    if (filters.search) params.set("search", filters.search);
    if (filters.tag) params.set("tag", filters.tag);

    let cancelled = false;
    studentRequest(navigate, `/problems?${params}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((err) => !cancelled && setError(err.message));

    return () => {
      cancelled = true;
    };
  }, [filters, page, navigate]);

  // sidebar numbers: if these fail, the sidebar cards are simply left out
  useEffect(() => {
    Promise.all([
      studentRequest(navigate, "/problems?page=1&status=all"),
      studentRequest(navigate, "/problems?page=1&status=solved"),
    ])
      .then(([all, solved]) => setStats({ total: all.total, solved: solved.total }))
      .catch(() => {});
    studentRequest(navigate, "/contests")
      .then((d) => setUpcoming(d.upcoming.slice(0, 3)))
      .catch(() => {});
    // same unsolved problem all day, a different one tomorrow
    studentRequest(navigate, "/problems?page=1&status=unsolved")
      .then((d) => {
        const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
        setDaily(d.problems[today % d.problems.length] ?? null);
      })
      .catch(() => {});
  }, [navigate]);

  const pages = data ? Math.max(Math.ceil(data.total / data.page_size), 1) : 1;
  const tags = data?.tags || [];

  const update = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const pickRandom = () => {
    const list = data.problems;
    navigate(`/student/problems/${list[Math.floor(Math.random() * list.length)].problem_id}`);
  };

  return (
    <div className="min-h-screen bg-white text-stone-900">
      <StudentNav />

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <main className="min-w-0 space-y-5">
          <h1 className="sr-only">Practice</h1>

          <Banners />

          <div className="flex flex-wrap gap-2">
            <button type="button" className={pill(!filters.tag)} onClick={() => update("tag", "")}>
              All topics
            </button>
            {(allTags ? tags : tags.slice(0, 7)).map((t) => (
              <button key={t} type="button" className={pill(filters.tag === t)} onClick={() => update("tag", t)}>
                {t}
              </button>
            ))}
            {tags.length > 7 && (
              <button type="button" className="cursor-pointer border-0 bg-transparent px-2 text-sm text-stone-500" onClick={() => setAllTags((v) => !v)}>
                {allTags ? "Show less" : "Show more"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-5">
            <input
              type="search"
              aria-label="Search problems"
              placeholder="Search questions"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="min-w-[200px] max-w-sm flex-1 rounded-full border border-transparent bg-stone-100 px-4 py-2 text-sm focus:border-orange-500 focus:outline-none"
            />
            <select
              aria-label="Filter by status"
              value={filters.status}
              onChange={(e) => update("status", e.target.value)}
              className="cursor-pointer rounded-full border-0 bg-stone-100 px-4 py-2 text-sm text-stone-700"
            >
              <option value="all">All status</option>
              <option value="unsolved">Unsolved</option>
              <option value="solved">Solved</option>
            </select>
            <div className="ml-auto flex items-center gap-3">
              {stats && (
                <span className="text-sm text-stone-500">
                  {stats.solved}/{stats.total} Solved
                </span>
              )}
              <button type="button" className={pageBtn} disabled={!data?.problems.length} onClick={pickRandom}>
                Pick random
              </button>
            </div>
          </div>

          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          {!data && !error && <Empty>Loading problems...</Empty>}
          {data && data.problems.length === 0 && <Empty>No problems found. Problems appear here after their contest ends.</Empty>}

          {data && data.problems.length > 0 && (
            <ul className="m-0 list-none p-0">
              {data.problems.map((p) => {
                const [level, color] = difficulty(p.rating);
                return (
                  <li key={p.problem_id} className="rounded-lg odd:bg-stone-50 hover:!bg-orange-50">
                    <Link to={`/student/problems/${p.problem_id}`} className="flex items-center gap-3 px-4 py-3.5 text-stone-900 no-underline">
                      <span className="w-5 shrink-0 text-center font-semibold text-orange-600">
                        {p.status === "solved" && <span aria-label="Solved">✓</span>}
                        {p.status === "attempted" && <span aria-label="Attempted">•</span>}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {p.problem_id}. {p.problem_name}
                      </span>
                      <span className="hidden w-28 text-right text-sm text-stone-400 sm:block">{p.solved_by} solved</span>
                      <span className={`w-12 text-right text-sm font-semibold ${color}`}>{level}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {data && pages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button type="button" className={pageBtn} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <span className="text-sm text-stone-500">
                Page {page} of {pages}
              </span>
              <button type="button" className={pageBtn} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          )}
        </main>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {stats && (
            <section className={`${card} flex items-center gap-4`}>
              <ProgressRing solved={stats.solved} total={stats.total} />
              <div>
                <h2 className="m-0 text-sm font-semibold">Your progress</h2>
                <p className="m-0 mt-1 text-2xl font-semibold">{stats.solved}</p>
                <p className="m-0 text-xs text-stone-500">of {stats.total} problems solved</p>
              </div>
            </section>
          )}

          <Leaderboard />

          {upcoming.length > 0 && (
            <section className={card}>
              <h2 className="m-0 text-sm font-semibold">Upcoming contests</h2>
              <ul className="m-0 mt-3 list-none space-y-3 p-0">
                {upcoming.map((c) => (
                  <li key={c.contest_id}>
                    <Link to={`/student/compete/${c.contest_id}`} className="block text-sm font-medium text-stone-900 no-underline hover:text-orange-600">
                      {c.contest_name}
                    </Link>
                    <span className="text-xs text-stone-500">{formatDateTime(c.start_time)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {daily && (
            <section className="rounded-xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-4">
              <h2 className="m-0 text-sm font-semibold text-orange-700">Daily challenge</h2>
              <p className="m-0 mt-2 font-semibold">{daily.problem_name}</p>
              <p className={`m-0 mt-1 text-xs font-semibold ${difficulty(daily.rating)[1]}`}>{difficulty(daily.rating)[0]}</p>
              <Link to={`/student/problems/${daily.problem_id}`} className="mt-3 block rounded-full bg-orange-600 py-2 text-center text-sm font-semibold text-white no-underline hover:bg-orange-700">
                Solve now
              </Link>
            </section>
          )}

          <Link to="/student/interview" className="relative block overflow-hidden rounded-xl bg-gradient-to-br from-[#4a1526] to-[#1c0a12] p-4 text-white no-underline">
            <div aria-hidden="true" className="absolute -right-8 -top-8 h-28 w-28 rounded-full border-[14px] border-orange-400/20" />
            <h2 className="m-0 text-base font-semibold">Mock interview</h2>
            <p className="m-0 mt-1 text-sm text-rose-100/80">Practise with a real interviewer. Premium feature.</p>
            <span className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-[#4a1526]">Book yours</span>
          </Link>
        </aside>
      </div>
    </div>
  );
}