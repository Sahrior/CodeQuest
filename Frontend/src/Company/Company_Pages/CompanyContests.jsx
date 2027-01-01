import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, Empty, btnDanger, btnOutline, btnSolid } from "../Company_Components/companyShared";
import { companyRequest } from "../Company_Components/companyApi";
import { StateBadge, formatDateTime, formatDuration } from "../../Student/Student_Components/contestShared";

export default function CompanyContests() {
  const navigate = useNavigate();
  const [contests, setContests] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    companyRequest(navigate, "/contests")
      .then((data) => setContests(data.contests))
      .catch((err) => setError(err.message));
  }, [navigate]);

  useEffect(load, [load]);

  const remove = async (contest) => {
    if (!window.confirm(`Delete "${contest.contest_name}" and its problems?`)) return;
    try {
      await companyRequest(navigate, `/contests/${contest.contest_id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <CompanyLayout title="Contests">
      {error && <p className="m-0 mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <Card
        title="Hiring contests"
        subtitle="Create a contest, publish it, then attach it to a job"
        action={
          <Link to="/company/contests/new" className={btnSolid}>
            Create contest
          </Link>
        }
      >
        {!contests ? (
          <Empty>{error ? "Could not load contests." : "Loading..."}</Empty>
        ) : contests.length === 0 ? (
          <Empty>No contests yet.</Empty>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {contests.map((c) => (
              <li key={c.contest_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{c.contest_name}</span>
                    <StateBadge state={c.state} />
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    {formatDateTime(c.start_time)} • {formatDuration(c.duration_min)} • {c.problem_count} problems •{" "}
                    {c.participants} registered • {c.job_name ? `Job: ${c.job_name}` : "Not attached to a job"}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!c.job_id && (c.state === "upcoming" || c.state === "live") && (
                    <Link to={`/company/create-job?contest=${c.contest_id}`} className={btnSolid}>
                      Create job with it
                    </Link>
                  )}
                  {(c.state === "live" || c.state === "ended") && (
                    <Link to={`/company/contests/${c.contest_id}/submissions`} className={btnOutline}>
                      Submissions
                    </Link>
                  )}
                  {c.editable && (
                    <Link to={`/company/contests/${c.contest_id}/edit`} className={btnOutline}>
                      Edit
                    </Link>
                  )}
                  {c.editable && !c.job_id && (
                    <button type="button" className={btnDanger} onClick={() => remove(c)}>
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </CompanyLayout>
  );
}