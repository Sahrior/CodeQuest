import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, Empty, btnDanger, btnOutline, btnSolid } from "../Company_Components/companyShared";
import { companyRequest } from "../Company_Components/companyApi";
import { formatDateTime } from "../../Student/Student_Components/contestShared";

const STATUS_STYLES = {
  open: "bg-emerald-100 text-emerald-700",
  draft: "bg-amber-100 text-amber-700",
  closed: "bg-stone-100 text-stone-600",
};

const ManageJobs = () => {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    companyRequest(navigate, "/jobs")
      .then((data) => setJobs(data.jobs))
      .catch((err) => setError(err.message));
  }, [navigate]);

  useEffect(load, [load]);

  const remove = async (job) => {
    if (!window.confirm(`Delete "${job.job_name}"?`)) return;
    try {
      await companyRequest(navigate, `/jobs/${job.job_id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <CompanyLayout title="Manage Jobs">
      {error && <p className="m-0 mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <Card
        title="Your job posts"
        action={
          <Link to="/company/create-job" className={btnSolid}>
            Create job
          </Link>
        }
      >
        {!jobs ? (
          <Empty>{error ? "Could not load your jobs." : "Loading..."}</Empty>
        ) : jobs.length === 0 ? (
          <Empty>You have not posted any job yet.</Empty>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {jobs.map((job) => (
              <li key={job.job_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{job.job_name}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[job.status]}`}>
                      {job.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    {job.applicants} applicant{job.applicants === 1 ? "" : "s"}
                    {job.contest_id
                      ? ` • Contest: ${job.contest_name} (${job.contest_state}) • Top ${job.shortlist_count} CVs` +
                        (job.shortlisted_at ? ` • ${job.visible_applicants} shortlisted` : "")
                      : " • No contest"}
                    {job.application_deadline ? ` • Deadline ${formatDateTime(job.application_deadline)}` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/company/jobs/${job.job_id}`} className={btnSolid}>
                    Applicants
                  </Link>
                  <Link to={`/company/jobs/${job.job_id}/edit`} className={btnOutline}>
                    Edit
                  </Link>
                  {job.applicants === 0 && (
                    <button type="button" className={btnDanger} onClick={() => remove(job)}>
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
};

export default ManageJobs;