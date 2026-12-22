import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Card, Chips, Empty } from "../Student_Components/shared";
import { RATING_COLOR, btnGhost, inputCls, studentRequest } from "../Student_Components/contestShared";

const STATUS_MARK = {
  solved: <span className="font-bold text-emerald-600">✓</span>,
  attempted: <span className="font-semibold text-amber-600">•</span>,
};

export default function Practice() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ search: "", tag: "", status: "all" });
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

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

  const pages = data ? Math.max(Math.ceil(data.total / data.page_size), 1) : 1;

  return (
    <div className="min-h-screen bg-orange-50 text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <div>
          <h1 className="m-0 text-2xl font-bold">Practice</h1>
          <p className="m-0 mt-1 text-sm text-stone-500">Problems from finished contests. Solve them at your own pace.</p>
        </div>

        <Card>
          <div className="flex flex-wrap gap-3">
            <input
              className={`${inputCls} min-w-[200px] flex-1`}
              placeholder="Search problems…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <select
              className={`${inputCls} cursor-pointer`}
              value={filters.tag}
              onChange={(e) => {
                setFilters((f) => ({ ...f, tag: e.target.value }));
                setPage(1);
              }}
            >
              <option value="">All tags</option>
              {(data?.tags || []).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              className={`${inputCls} cursor-pointer`}
              value={filters.status}
              onChange={(e) => {
                setFilters((f) => ({ ...f, status: e.target.value }));
                setPage(1);
              }}
            >
              <option value="all">All problems</option>
              <option value="unsolved">Unsolved</option>
              <option value="solved">Solved</option>
            </select>
          </div>
        </Card>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <Card>
          {!data && !error ? (
            <Empty>Loading problems...</Empty>
          ) : data && data.problems.length === 0 ? (
            <Empty>No problems found. Problems appear here after their contest ends.</Empty>
          ) : (
            data && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="text-xs text-stone-500">
                      <th className="w-10 py-2 font-medium" />
                      <th className="py-2 font-medium">Problem</th>
                      <th className="py-2 font-medium">Tags</th>
                      <th className="py-2 font-medium">Rating</th>
                      <th className="py-2 font-medium">Solved by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.problems.map((p) => (
                      <tr key={p.problem_id} className={`border-t border-orange-50 ${p.status === "solved" ? "bg-emerald-50/50" : ""}`}>
                        <td className="py-3 text-center">{STATUS_MARK[p.status]}</td>
                        <td className="py-3 pr-3">
                          <Link to={`/student/problems/${p.problem_id}`} className="font-medium text-stone-900 no-underline hover:text-orange-600">
                            {p.problem_name}
                          </Link>
                          {p.contest_name && <div className="text-xs text-stone-400">{p.contest_name}</div>}
                        </td>
                        <td className="py-3 pr-3">{p.tags.length > 0 ? <Chips items={p.tags} tone="bg-orange-100 text-orange-700" /> : <span className="text-stone-400">—</span>}</td>
                        <td className="py-3 font-semibold" style={{ color: RATING_COLOR(p.rating) }}>{p.rating}</td>
                        <td className="py-3">{p.solved_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {data && pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button type="button" className={btnGhost} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                ← Prev
              </button>
              <span className="text-sm text-stone-600">
                Page {page} of {pages}
              </span>
              <button type="button" className={btnGhost} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next →
              </button>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}