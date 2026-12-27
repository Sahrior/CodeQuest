import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Avatar, Card, Empty } from "../Student_Components/shared";
import { JOB_TYPE_LABELS, formatDateTime, inputCls, studentRequest } from "../Student_Components/contestShared";

export default function Apply() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      studentRequest(navigate, `/jobs?search=${encodeURIComponent(search)}`)
        .then((data) => {
          if (cancelled) return;
          setError("");
          setJobs(data.jobs);
        })
        .catch((err) => !cancelled && setError(err.message));
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, navigate]);

  return (
    <div className="min-h-screen bg-orange-50 text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <div>
          <h1 className="m-0 text-2xl font-bold">Jobs</h1>
          <p className="m-0 mt-1 text-sm text-stone-500">Browse open positions and apply with your CV.</p>
        </div>

        <input
          className={`${inputCls} w-full`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title, company or location"
          aria-label="Search jobs"
        />

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <Card>
          {!jobs ? (
            <Empty>{error ? "Could not load jobs." : "Loading jobs..."}</Empty>
          ) : jobs.length === 0 ? (
            <Empty>No jobs found.</Empty>
          ) : (
            <ul className="m-0 list-none space-y-3 p-0">
              {jobs.map((job) => (
                <li key={job.job_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={job.company_name} src={job.logo_url} size={40} />
                    <div className="min-w-0">
                      <Link to={`/student/jobs/${job.job_id}`} className="font-semibold text-stone-900 no-underline hover:text-orange-600">
                        {job.job_name}
                      </Link>
                      <div className="mt-1 text-xs text-stone-500">
                        {[job.company_name, job.location, JOB_TYPE_LABELS[job.job_type], job.salary_range].filter(Boolean).join(" • ")}
                        {job.application_deadline ? ` • Apply by ${formatDateTime(job.application_deadline)}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {job.contest_id && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">Contest round</span>
                    )}
                    {job.applied && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Applied</span>
                    )}
                    <Link to={`/student/jobs/${job.job_id}`} className="text-sm font-semibold text-orange-600">
                      Details
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>
    </div>
  );
}