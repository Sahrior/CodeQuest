import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Avatar, Card, Empty } from "../Student_Components/shared";
import {
  JOB_TYPE_LABELS,
  btnSolid,
  formatDateTime,
  inputCls,
  studentRequest,
} from "../Student_Components/contestShared";

const MAX_CV_MB = 5;

const STATUS_TEXT = {
  applied: "Your application was sent to the company.",
  contest_pending: "Application received. Your contest performance decides the shortlist.",
  contest_completed: "The contest is over. You were not among the shortlisted candidates.",
  shortlisted: "You have been shortlisted.",
  selected: "Congratulations, you have been selected.",
  rejected: "Your application was not successful.",
};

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
    <form onSubmit={submit} className="space-y-3">
      {error && <p className="m-0 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <label className="block text-sm">
        <span className="mb-1 block font-semibold">CV (PDF, DOC or DOCX, up to {MAX_CV_MB} MB)</span>
        <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-semibold">Note to the company (optional)</span>
        <textarea className={`${inputCls} w-full`} rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      {job.contest_id && (
        <p className="m-0 text-xs text-stone-500">Applying also registers you for the contest “{job.contest_name}”.</p>
      )}

      <button type="submit" className={btnSolid} disabled={sending}>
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

  const load = useCallback(() => {
    studentRequest(navigate, `/jobs/${jobId}`)
      .then((data) => setJob(data.job))
      .catch((err) => setError(err.message));
  }, [jobId, navigate]);

  useEffect(load, [load]);

  return (
    <div className="min-h-screen bg-orange-50 text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:px-6">
        <Link to="/student/jobs" className="text-sm font-medium text-orange-600 no-underline hover:underline">
          ← All jobs
        </Link>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!job && !error && <p className="text-sm text-stone-500">Loading job...</p>}

        {job && (
          <>
            <Card>
              <div className="flex items-center gap-3">
                <Avatar name={job.company_name} src={job.logo_url} size={48} />
                <div>
                  <h1 className="m-0 text-2xl font-bold">{job.job_name}</h1>
                  <p className="m-0 mt-1 text-sm text-stone-500">
                    {[job.company_name, job.location, JOB_TYPE_LABELS[job.job_type]].filter(Boolean).join(" • ")}
                  </p>
                </div>
              </div>
              <dl className="mb-0 mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-stone-500">Salary</dt>
                  <dd className="m-0 font-medium">{job.salary_range || "Not specified"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Apply by</dt>
                  <dd className="m-0 font-medium">
                    {job.application_deadline
                      ? formatDateTime(job.application_deadline)
                      : job.contest_id
                        ? "Before the contest ends"
                        : "No deadline"}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card title="Description">
              <p className="m-0 whitespace-pre-line text-sm leading-relaxed">{job.description}</p>
            </Card>

            <Card title="Requirements">
              <p className="m-0 whitespace-pre-line text-sm leading-relaxed">{job.requirements}</p>
            </Card>

            {job.contest_id && (
              <Card title="Contest round">
                <p className="m-0 text-sm">
                  <span className="font-semibold">{job.contest_name}</span>
                  <br />
                  {formatDateTime(job.contest_start)} to {formatDateTime(job.contest_end)}
                  <br />
                  The CVs of the top {job.shortlist_count} applicants in this contest are sent to the company. Submit at least
                  one solution to be ranked.
                </p>
                {job.applied && (
                  <Link to={`/student/compete/${job.contest_id}`} className={`${btnSolid} mt-3`}>
                    Go to contest
                  </Link>
                )}
              </Card>
            )}

            <Card title={job.applied ? "Your application" : "Apply for this job"}>
              {job.applied ? (
                <p className="m-0 text-sm">
                  {STATUS_TEXT[job.application_status]}
                  <span className="mt-1 block text-xs text-stone-500">
                    Sent {formatDateTime(job.applied_at)} with {job.cv_name}
                  </span>
                </p>
              ) : job.apply_open ? (
                <ApplyForm job={job} onApplied={load} />
              ) : (
                <Empty>Applications for this job are closed.</Empty>
              )}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}