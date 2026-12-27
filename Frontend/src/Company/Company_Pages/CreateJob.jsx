import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, Empty, btnOutline, btnSolid, linkSmall } from "../Company_Components/companyShared";
import { companyRequest } from "../Company_Components/companyApi";
import { formatDateTime, inputCls } from "../../Student/Student_Components/contestShared";

const EMPTY = {
  job_name: "",
  description: "",
  requirements: "",
  location: "",
  job_type: "full_time",
  salary_range: "",
  application_deadline: "",
  contest_id: "",
  shortlist_count: 20,
  status: "draft",
};

const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function Field({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-stone-500">{label}</span>
      {children}
    </label>
  );
}

// Used both for /company/create-job and /company/jobs/:id/edit
const CreateJob = () => {
  const { id } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ ...EMPTY, contest_id: search.get("contest") || "" });
  const [job, setJob] = useState(null);
  const [contests, setContests] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    companyRequest(navigate, `/jobs/contest-options${id ? `?job=${id}` : ""}`)
      .then((data) => setContests(data.contests))
      .catch((err) => setError(err.message));

    if (!id) return;

    companyRequest(navigate, `/jobs/${id}`)
      .then(({ job: saved }) => {
        setJob(saved);
        const next = {};
        Object.keys(EMPTY).forEach((key) => (next[key] = saved[key] ?? EMPTY[key]));
        next.application_deadline = toLocalInput(saved.application_deadline);
        setForm(next);
        setLoading(false);
      })
      .catch((err) => setError(err.message));
  }, [id, navigate]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const contestOver = Boolean(job && (job.shortlisted_at || job.contest_state === "ended"));
  const contestLocked = contestOver || Boolean(job && job.applicants > 0);

  const save = async (status) => {
    setSaving(true);
    setError("");
    try {
      await companyRequest(navigate, id ? `/jobs/${id}` : "/jobs", {
        method: id ? "PUT" : "POST",
        body: {
          ...form,
          status,
          application_deadline: form.application_deadline ? new Date(form.application_deadline).toISOString() : null,
          contest_id: form.contest_id ? Number(form.contest_id) : null,
          shortlist_count: Number(form.shortlist_count),
        },
      });
      navigate("/company/jobs");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const title = id ? "Edit Job" : "Create Job";

  if (loading) {
    return (
      <CompanyLayout title={title}>
        <Card>
          <Empty>{error || "Loading..."}</Empty>
        </Card>
      </CompanyLayout>
    );
  }

  return (
    <CompanyLayout title={title}>
      {error && <p className="m-0 mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="space-y-5">
        <Card title="Job details">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Job title" className="md:col-span-2">
              <input className={`${inputCls} w-full`} maxLength={200} value={form.job_name} onChange={set("job_name")} placeholder="Junior Backend Engineer" />
            </Field>
            <Field label="Description" className="md:col-span-2">
              <textarea className={`${inputCls} w-full`} rows={6} maxLength={10000} value={form.description} onChange={set("description")} />
            </Field>
            <Field label="Requirements" className="md:col-span-2">
              <textarea className={`${inputCls} w-full`} rows={5} maxLength={10000} value={form.requirements} onChange={set("requirements")} />
            </Field>
            <Field label="Location">
              <input className={`${inputCls} w-full`} maxLength={150} value={form.location} onChange={set("location")} placeholder="Dhaka / Remote" />
            </Field>
            <Field label="Job type">
              <select className={`${inputCls} w-full`} value={form.job_type} onChange={set("job_type")}>
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="internship">Internship</option>
                <option value="contract">Contract</option>
              </select>
            </Field>
            <Field label="Salary">
              <input className={`${inputCls} w-full`} maxLength={100} value={form.salary_range} onChange={set("salary_range")} placeholder="40,000 - 60,000 BDT / month" />
            </Field>
            <Field label="Application deadline (optional)">
              <input type="datetime-local" className={`${inputCls} w-full`} value={form.application_deadline} onChange={set("application_deadline")} />
            </Field>
          </div>
        </Card>

        <Card
          title="Programming contest (optional)"
          subtitle="Applicants are registered automatically. Only the top performers' CVs are released to you after it ends."
          action={
            <Link to="/company/contests/new" className={linkSmall}>
              New contest
            </Link>
          }
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Contest">
              <select className={`${inputCls} w-full`} value={form.contest_id} onChange={set("contest_id")} disabled={contestLocked}>
                <option value="">No contest (you receive every CV directly)</option>
                {contests.map((c) => (
                  <option key={c.contest_id} value={c.contest_id}>
                    {c.contest_name} ({formatDateTime(c.start_time)})
                  </option>
                ))}
              </select>
            </Field>
            {form.contest_id && (
              <Field label="Number of top candidates' CVs to review">
                <input type="number" min={1} max={1000} className={`${inputCls} w-full`} value={form.shortlist_count} onChange={set("shortlist_count")} disabled={contestOver} />
              </Field>
            )}
          </div>
          {contestLocked && (
            <p className="m-0 mt-3 text-xs text-stone-500">
              {contestOver ? "The contest is over, so these settings are locked." : "Students have applied, so the contest cannot be changed."}
            </p>
          )}
        </Card>

        <div className="flex flex-wrap gap-2">
          {(!job || job.applicants === 0) && (
            <button type="button" className={btnOutline} disabled={saving} onClick={() => save("draft")}>
              Save draft
            </button>
          )}
          <button type="button" className={btnSolid} disabled={saving} onClick={() => save("open")}>
            {saving ? "Saving..." : job?.status === "open" ? "Save changes" : "Publish job"}
          </button>
          {job && job.status !== "draft" && (
            <button type="button" className={btnOutline} disabled={saving} onClick={() => save("closed")}>
              Close applications
            </button>
          )}
        </div>
      </div>
    </CompanyLayout>
  );
};

export default CreateJob;