import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, Empty, btnOutline, btnSolid, linkSmall } from "../Company_Components/companyShared";
import { companyRequest, downloadCv } from "../Company_Components/companyApi";
import { formatDateTime, inputCls } from "../../Student/Student_Components/contestShared";

const STATUS_LABELS = { applied: "New", shortlisted: "Shortlisted", selected: "Selected", rejected: "Rejected" };

export default function JobApplicants() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    companyRequest(navigate, `/jobs/${id}/applicants`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id, navigate]);

  useEffect(load, [load]);

  const run = async (action) => {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  };

  const setStatus = (applicationId, status) =>
    run(async () => {
      await companyRequest(navigate, `/applications/${applicationId}`, { method: "PATCH", body: { status } });
      load();
    });

  const job = data?.job;
  const hasContest = Boolean(job?.contest_id);

  return (
    <CompanyLayout title="Applicants">
      <Link to="/company/jobs" className={linkSmall}>
        ← All jobs
      </Link>

      {error && <p className="m-0 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <Card
        className="mt-3"
        title={job?.job_name || "Applicants"}
        subtitle={
          job &&
          `${job.applicants} application${job.applicants === 1 ? "" : "s"}` +
            (hasContest ? ` • Top ${job.shortlist_count} by "${job.contest_name}"` : "")
        }
        action={
          <button type="button" className={btnOutline} onClick={load}>
            Refresh
          </button>
        }
      >
        {!data ? (
          <Empty>{error ? "Could not load applicants." : "Loading..."}</Empty>
        ) : !data.released ? (
          <Empty>
            {job.contest_state === "ended"
              ? "The contest has ended and submissions are still being judged. Refresh in a minute."
              : `CVs are released after the contest ends (${formatDateTime(job.contest_end)}).`}
          </Empty>
        ) : data.applicants.length === 0 ? (
          <Empty>{hasContest ? "No applicant submitted a solution in the contest." : "Nobody has applied yet."}</Empty>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {data.applicants.map((a) => (
              <li key={a.application_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 px-4 py-3">
                <div className="min-w-0">
                  <div className="font-semibold">
                    {hasContest && <span className="mr-2 text-orange-600">#{a.contest_rank}</span>}
                    {a.name}
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    {a.email}
                    {a.university ? ` • ${a.university}` : ""}
                    {hasContest ? ` • ${a.contest_score} points` : ""} • Applied {formatDateTime(a.applied_at)}
                  </div>
                  {a.cover_note && <p className="m-0 mt-2 whitespace-pre-line text-sm text-stone-700">{a.cover_note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Status of ${a.name}`}
                    className={inputCls}
                    value={a.status}
                    onChange={(e) => setStatus(a.application_id, e.target.value)}
                  >
                    {a.status === "applied" && <option value="applied">{STATUS_LABELS.applied}</option>}
                    {["shortlisted", "selected", "rejected"].map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={btnSolid}
                    onClick={() => run(() => downloadCv(navigate, a.application_id, a.cv_name))}
                  >
                    Download CV
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </CompanyLayout>
  );
}