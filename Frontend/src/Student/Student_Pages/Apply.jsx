import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Avatar, Empty } from "../Student_Components/shared";
import { JOB_TYPE_LABELS, formatDateTime, studentRequest } from "../Student_Components/contestShared";

const FILTERS = [
  ["all", "All jobs", () => true],
  ["contest", "With contest", (job) => Boolean(job.contest_id)],
  ["direct", "Direct apply", (job) => !job.contest_id],
  ["applied", "Applied", (job) => Boolean(job.applied)],
];

const card = "rounded-xl border border-stone-200 bg-white p-5";

function Deadline({ date }) {
  if (!date) return <span className="text-xs text-stone-400">No deadline</span>;
  const days = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
  const text = days < 0 ? "Deadline passed" : days <= 1 ? "Closing soon" : `${days} days left`;

  return (
    <span title={formatDateTime(date)} className={`text-xs font-semibold ${days >= 0 && days <= 3 ? "text-orange-600" : "text-stone-500"}`}>
      {text}
    </span>
  );
}

function JobCard({ job }) {
  const page = `/student/jobs/${job.job_id}`;
  const facts = [job.location, JOB_TYPE_LABELS[job.job_type], job.salary_range].filter(Boolean);

  return (
    <li className="flex flex-col rounded-xl border border-stone-200 bg-white p-5 transition-shadow hover:border-orange-300 hover:shadow-md">
      <div className="flex items-start gap-3">
        <Avatar name={job.company_name} src={job.logo_url} size={44} />
        <div className="min-w-0 flex-1">
          <Link to={page} className="block text-base font-semibold text-stone-900 no-underline hover:text-orange-600">
            {job.job_name}
          </Link>
          <p className="m-0 text-sm text-stone-500">{job.company_name}</p>
        </div>
        {Boolean(job.applied) && <span className="rounded-full bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white">Applied</span>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {facts.map((fact) => (
          <span key={fact} className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600">
            {fact}
          </span>
        ))}
        {job.contest_id && <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">Contest round</span>}
      </div>

      <div className="mt-auto flex items-center justify-between pt-5">
        <Deadline date={job.application_deadline} />
        <Link to={page} className="rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white no-underline hover:bg-orange-700">
          View details
        </Link>
      </div>
    </li>
  );
}

export default function Apply() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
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

  const match = FILTERS.find(([key]) => key === filter)[2];
  const shown = jobs?.filter(match) ?? [];

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <StudentNav />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-6">
        <header className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#1c120d] to-[#7c2d12] p-6 text-white md:p-10">
          <div aria-hidden="true" className="absolute -right-10 -top-20 h-72 w-72 rounded-full border-[40px] border-orange-400/20" />
          <div aria-hidden="true" className="absolute -bottom-24 right-40 h-52 w-52 rounded-full border-[28px] border-orange-400/10" />
          <div className="relative max-w-xl">
            <h1 className="m-0 text-3xl font-semibold md:text-4xl">Find your next job</h1>
            <p className="m-0 mt-2 text-sm text-orange-100">Browse open positions and apply with your CV.</p>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, company or location"
              aria-label="Search jobs"
              className="mt-6 box-border w-full rounded-full border-0 bg-white px-5 py-3 text-sm text-stone-900 focus:outline-2 focus:outline-orange-500"
            />
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <main className="min-w-0 space-y-4">
            <div className="flex flex-wrap gap-2">
              {FILTERS.map(([key, label, test]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={`cursor-pointer rounded-full border-0 px-4 py-2 text-sm font-semibold ${
                    filter === key ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 hover:text-orange-600"
                  }`}
                >
                  {label} {jobs && <span className="ml-1 opacity-60">{jobs.filter(test).length}</span>}
                </button>
              ))}
            </div>

            {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

            {!jobs ? (
              <Empty>{error ? "Could not load jobs." : "Loading jobs..."}</Empty>
            ) : shown.length === 0 ? (
              <Empty>No jobs found. Try another search or filter.</Empty>
            ) : (
              <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
                {shown.map((job) => (
                  <JobCard key={job.job_id} job={job} />
                ))}
              </ul>
            )}
          </main>

          <aside className="space-y-4">
            <section className={card}>
              <h2 className="m-0 text-sm font-semibold">How contest hiring works</h2>
              <ol className="m-0 mt-4 list-none space-y-4 p-0">
                {["Apply to a job with your CV", "Take the company’s coding contest", "Top performers get shortlisted"].map((step, i) => (
                  <li key={step} className="flex items-center gap-3 text-sm text-stone-600">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orange-100 text-xs font-semibold text-orange-700">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>

            <Link to="/student/practice" className="block rounded-xl bg-gradient-to-br from-[#2b1d5c] to-[#0f1029] p-5 text-white no-underline">
              <h2 className="m-0 text-base font-semibold">Get contest ready</h2>
              <p className="m-0 mt-1 text-sm text-indigo-200">Sharpen your skills before the hiring round.</p>
              <span className="mt-4 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-[#1d1b4b]">Practise now</span>
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}