import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Avatar, Empty } from "../Student_Components/shared";
import { JOB_TYPE_LABELS, formatDateTime, studentRequest } from "../Student_Components/contestShared";

const MAX_CV_MB = 5;

const STATUS_TEXT = {
  applied: "Your application was sent to the company.",
  contest_pending: "Application received. Your contest performance decides the shortlist.",
  contest_completed: "The contest is over. You were not among the shortlisted candidates.",
  shortlisted: "You have been shortlisted.",
  selected: "Congratulations, you have been selected.",
  rejected: "Your application was not successful.",
};

const card = "rounded-xl border border-stone-200 bg-white p-6";
const heading = "m-0 mb-4 text-lg font-semibold";
const primary =
  "inline-block cursor-pointer rounded-full border-0 bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white no-underline hover:bg-orange-700 disabled:opacity-60";

function ApplyForm({ job, onApplied }) {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    if (!file) return setError("Attach your CV first");
    if (file.size > MAX_CV_MB * 1024 * 1024) return setError(`Your CV is larger than ${MAX_CV_MB} MB`);

    const body = new FormData();
    body.append("cv", file);
    body.append("cover_note", note);

    setSending(true);
    try {
      await studentRequest(navigate, `/jobs/${job.job_id}/apply`, { method: "POST", body });
      onApplied();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <label className="block cursor-pointer rounded-lg border-2 border-dashed border-stone-300 p-5 text-center text-sm focus-within:border-orange-500 hover:border-orange-500">
        <span className="block break-all font-semibold text-stone-800">{file ? file.name : "Click to choose your CV"}</span>
        <span className="mt-1 block text-xs text-stone-500">PDF, DOC or DOCX, up to {MAX_CV_MB} MB</span>
        <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] || null)} className="sr-only" />
      </label>

      <label className="block text-sm">
        <span className="mb-2 block font-semibold">Note to the company (optional)</span>
        <textarea
          rows={4}
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="box-border w-full rounded-lg border border-stone-300 px-4 py-3 text-sm focus:border-orange-500 focus:outline-none"
        />
      </label>

      {job.contest_id && <p className="m-0 text-xs text-stone-500">Applying also registers you for the contest “{job.contest_name}”.</p>}

      <button type="submit" className={primary} disabled={sending}>
        {sending ? "Sending..." : "Submit application"}
      </button>
    </form>
  );
}

export default function JobDetail() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [error, setError] = useState("");
  const [others, setOthers] = useState([]);

  const load = useCallback(() => {
    studentRequest(navigate, `/jobs/${jobId}`)
      .then((data) => setJob(data.job))
      .catch((err) => setError(err.message));
  }, [jobId, navigate]);

  useEffect(load, [load]);

  // "More jobs" list on the side; the page works without it
  useEffect(() => {
    studentRequest(navigate, "/jobs?search=")
      .then((data) => setOthers(data.jobs.filter((j) => String(j.job_id) !== String(jobId)).slice(0, 4)))
      .catch(() => {});
  }, [jobId, navigate]);

  const deadline = job?.application_deadline
    ? formatDateTime(job.application_deadline)
    : job?.contest_id
      ? "Before the contest ends"
      : "No deadline";

  const scrollToApply = () => document.getElementById("apply")?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <StudentNav />

      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
        <Link to="/student/jobs" className="text-sm font-semibold text-stone-500 no-underline hover:text-orange-600">
          ← All jobs
        </Link>

        {error && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!job && !error && <p className="text-sm text-stone-500">Loading job...</p>}

        {job && (
          <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
            <main className="min-w-0 space-y-5">
              <header className={`${card} overflow-hidden !p-0`}>
                <div className="relative h-32 overflow-hidden bg-gradient-to-r from-[#1c120d] to-[#9a3412]">
                  <div aria-hidden="true" className="absolute -right-10 -top-24 h-60 w-60 rounded-full border-[32px] border-orange-400/20" />
                </div>
                <div className="px-6 pb-6">
                  <div className="relative -mt-11 inline-block rounded-full bg-white p-1.5">
                    <Avatar name={job.company_name} src={job.logo_url} size={80} />
                  </div>
                  <h1 className="m-0 mt-2 text-2xl font-semibold">{job.job_name}</h1>
                  <p className="m-0 mt-1 text-base text-stone-800">{job.company_name}</p>
                  <p className="m-0 mt-1 text-sm text-stone-500">{[job.location, `Apply by: ${deadline}`].filter(Boolean).join(" · ")}</p>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    {JOB_TYPE_LABELS[job.job_type] && <span className="rounded-md bg-stone-100 px-3 py-1.5 text-stone-700">{JOB_TYPE_LABELS[job.job_type]}</span>}
                    {job.salary_range && <span className="rounded-md bg-stone-100 px-3 py-1.5 text-stone-700">{job.salary_range}</span>}
                    {job.contest_id && <span className="rounded-md bg-orange-100 px-3 py-1.5 text-orange-700">Contest round</span>}
                  </div>

                  <div className="mt-5">
                    {job.applied ? (
                      <span className="inline-block rounded-full bg-stone-900 px-5 py-2 text-sm font-semibold text-white">Applied</span>
                    ) : job.apply_open ? (
                      <button type="button" className={primary} onClick={scrollToApply}>
                        Apply now
                      </button>
                    ) : (
                      <span className="text-sm font-semibold text-stone-500">No longer accepting applications</span>
                    )}
                  </div>
                </div>
              </header>

              <section className={card}>
                <h2 className={heading}>About the job</h2>
                <p className="m-0 whitespace-pre-line text-sm leading-7 text-stone-700">{job.description || "No description provided."}</p>
                {job.requirements && (
                  <>
                    <h3 className="mb-2 mt-6 text-base font-semibold">Requirements</h3>
                    <p className="m-0 whitespace-pre-line text-sm leading-7 text-stone-700">{job.requirements}</p>
                  </>
                )}
              </section>

              {job.contest_id && (
                <section className={card}>
                  <h2 className={heading}>Contest round</h2>
                  <p className="m-0 font-semibold">{job.contest_name}</p>
                  <p className="m-0 mt-1 text-sm text-stone-500">
                    {formatDateTime(job.contest_start)} to {formatDateTime(job.contest_end)}
                  </p>
                  <p className="m-0 mt-3 text-sm leading-7 text-stone-700">
                    The CVs of the top {job.shortlist_count} applicants in this contest are sent to the company. Submit at least one solution to be ranked.
                  </p>
                  {job.applied && (
                    <Link to={`/student/compete/${job.contest_id}`} className={`${primary} mt-4`}>
                      Go to contest
                    </Link>
                  )}
                </section>
              )}

              <section id="apply" className={card}>
                <h2 className={heading}>{job.applied ? "Your application" : "Apply for this job"}</h2>
                {job.applied ? (
                  <div className="border-l-4 border-orange-600 pl-4">
                    <p className="m-0 text-sm font-semibold">{STATUS_TEXT[job.application_status]}</p>
                    <p className="m-0 mt-1 break-all text-xs text-stone-500">
                      Sent {formatDateTime(job.applied_at)} with {job.cv_name}
                    </p>
                  </div>
                ) : job.apply_open ? (
                  <ApplyForm job={job} onApplied={load} />
                ) : (
                  <Empty>Applications for this job are closed.</Empty>
                )}
              </section>
            </main>

            <aside className="space-y-5">
              <section className={card}>
                <h2 className={heading}>Job overview</h2>
                <dl className="m-0 space-y-3 text-sm">
                  {[
                    ["Salary", job.salary_range || "Not specified"],
                    ["Job type", JOB_TYPE_LABELS[job.job_type] || "Not specified"],
                    ["Location", job.location || "Not specified"],
                    ["Apply by", deadline],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-stone-500">{label}</dt>
                      <dd className="m-0 font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {others.length > 0 && (
                <section className={card}>
                  <h2 className={heading}>More jobs</h2>
                  <ul className="m-0 list-none divide-y divide-stone-100 p-0">
                    {others.map((j) => (
                      <li key={j.job_id}>
                        <Link to={`/student/jobs/${j.job_id}`} className="flex items-center gap-3 py-3 text-stone-900 no-underline hover:text-orange-600">
                          <Avatar name={j.company_name} src={j.logo_url} size={40} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold">{j.job_name}</span>
                            <span className="block truncate text-xs text-stone-500">{j.company_name}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}