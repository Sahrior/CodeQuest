import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, Empty, btnOutline, linkSmall, timeAgo } from "../Company_Components/companyShared";
import { API_URL } from "../../api";

const PIE_COLORS = ["#f97316", "#fb923c", "#fdba74", "#c2410c"];

const STATUS_LABELS = {
  applied: "Applied",
  contest_pending: "Contest pending",
  contest_completed: "Contest completed",
  shortlisted: "Shortlisted",
  rejected: "Rejected",
  selected: "Selected",
};

const tooltipStyle = {
  borderRadius: 10,
  border: "1px solid #fed7aa",
  fontSize: 12,
};

const buildTimeline = (timeline, today, days = 14) => {
  const byDay = {};
  timeline.forEach((entry) => {
    byDay[entry.day] = entry.count;
  });

  const end = new Date(`${today}T00:00:00Z`);
  const result = [];

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - i);
    const key = date.toISOString().slice(0, 10);

    result.push({
      date: date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }),
      applicants: byDay[key] || 0,
    });
  }

  return result;
};

function StatCard({ label, value, note, badge, badgeTone, icon }) {
  return (
    <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-orange-100 text-orange-600">
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={icon} />
          </svg>
        </div>
        {badge && (
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}>{badge}</span>
        )}
      </div>
      <div className="mt-3 text-xs text-stone-500">{label}</div>
      <div className="mt-0.5 text-3xl font-bold text-stone-900">{value}</div>
      <div className="mt-1 text-xs text-emerald-600">{note}</div>
    </div>
  );
}

const CompanyHome = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login");
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(`${API_URL}/api/company/home`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/login");
          return;
        }

        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(
            json.message ||
              (res.status === 404
                ? "The server does not have the company routes yet. Update the backend files and restart it."
                : "Could not load your dashboard")
          );
        }

        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message === "Failed to fetch"
              ? "Cannot reach the server. Is the backend running?"
              : err.message
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (!data) {
    return (
      <CompanyLayout title="Dashboard">
        <p className="py-24 text-center text-sm text-stone-500">{error || "Loading your dashboard..."}</p>
      </CompanyLayout>
    );
  }

  const { company, stats, completeness } = data;
  const timeline = buildTimeline(data.applications_timeline, data.today);
  const timelineTotal = timeline.reduce((sum, day) => sum + day.applicants, 0);
  const openJobs = data.job_distribution.reduce((sum, item) => sum + item.value, 0);

  return (
    <CompanyLayout title="Dashboard" company={company}>
      {!company.is_verified && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <div>
            <div className="text-sm font-semibold text-amber-900">Your company is waiting for verification</div>
            <p className="m-0 mt-0.5 text-xs leading-relaxed text-amber-800">
              An admin reviews every company before it can post jobs.{" "}
              {company.has_document
                ? "Your document was received. Meanwhile you can finish your profile."
                : "Upload your business document in your profile to speed this up."}
            </p>
          </div>
          <Link to="/company/profile" className={btnOutline}>
            {company.has_document ? "Edit profile" : "Upload document"}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active jobs"
          value={stats.active_jobs}
          note={`${stats.jobs_last_30_days} posted in the last 30 days`}
          badge="Live"
          badgeTone="bg-orange-100 text-orange-700"
          icon="M3 7h18v13H3zM8 7V4h8v3"
        />
        <StatCard
          label="Applicants"
          value={stats.applicants}
          note={`${stats.applicants_last_7_days} new in the last 7 days`}
          badge="Active"
          badgeTone="bg-emerald-100 text-emerald-700"
          icon="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"
        />
        <StatCard
          label="Shortlisted"
          value={stats.shortlisted}
          note="Candidates you moved forward"
          icon="M9 12l2 2 4-4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"
        />
        <StatCard
          label="Selected"
          value={stats.selected}
          note="Candidates you chose to hire"
          icon="M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 13.9L7 22l5-3 5 3-1.2-8.1"
        />
      </div>

      <div className="mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title="Applications" subtitle={`${timelineTotal} applications in the last 14 days`}>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fillApplicants" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#ffedd5" vertical={false} />
                  <XAxis dataKey="date" interval={1} tick={{ fontSize: 11, fill: "#78716c" }} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#78716c" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="applicants"
                    name="Applicants"
                    stroke="#ea580c"
                    strokeWidth={2}
                    fill="url(#fillApplicants)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Recent activity" action={<Link to="/company/jobs" className={linkSmall}>View all</Link>}>
            {data.recent_activity.length === 0 ? (
              <Empty>
                Nothing yet. When you post jobs and students apply, the latest updates will show up here.
              </Empty>
            ) : (
              <div className="flex flex-col gap-3">
                {data.recent_activity.map((item, index) => {
                  const isJob = item.type === "job";

                  return (
                    <div
                      key={`${item.type}-${index}`}
                      className="flex items-center gap-4 rounded-xl border border-orange-100 bg-white px-4 py-3"
                    >
                      <div
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                          isJob ? "bg-orange-100 text-orange-600" : "bg-sky-100 text-sky-600"
                        }`}
                      >
                        <svg
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path
                            d={
                              isJob
                                ? "M3 7h18v13H3zM8 7V4h8v3"
                                : "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6"
                            }
                          />
                        </svg>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-stone-900">
                          {isJob ? `New job posted: ${item.title}` : `${item.person} applied for ${item.title}`}
                        </div>
                        <div className="truncate text-xs text-stone-500">
                          {isJob
                            ? "The job listing was published on the portal."
                            : `Current status: ${STATUS_LABELS[item.status] || item.status}`}
                        </div>
                      </div>

                      <div className="shrink-0 text-xs text-stone-400">{timeAgo(item.at)}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <section className="rounded-2xl bg-[linear-gradient(135deg,#f97316,#ea580c)] p-6 text-white shadow-sm">
            <h2 className="m-0 text-xl font-bold">Need to hire fast?</h2>
            <p className="m-0 mb-4 mt-1.5 max-w-lg text-sm leading-relaxed text-orange-50">
              Create a job post and reach students who already proved their skills in coding contests.
            </p>
            <Link
              to="/company/create-job"
              className="inline-block rounded-lg bg-white px-5 py-2 text-sm font-semibold text-orange-600 no-underline hover:bg-orange-50"
            >
              Create a job
            </Link>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-5">
          <Card title="Job distribution" subtitle="Your open jobs by type">
            {openJobs === 0 ? (
              <Empty>No open jobs yet.</Empty>
            ) : (
              <>
                <div className="relative h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.job_distribution}
                        dataKey="value"
                        nameKey="label"
                        innerRadius={55}
                        outerRadius={78}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {data.job_distribution.map((entry, index) => (
                          <Cell key={entry.label} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-bold leading-none text-stone-900">{openJobs}</span>
                    <span className="mt-1 text-xs text-stone-500">open jobs</span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-stone-600">
                  {data.job_distribution.map((entry, index) => (
                    <span key={entry.label} className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ background: PIE_COLORS[index % PIE_COLORS.length] }}
                      />
                      {entry.label} {entry.value}
                    </span>
                  ))}
                </div>
              </>
            )}
          </Card>

          <Card title="Applicants per job" subtitle="Your five most popular jobs">
            {data.top_jobs.length === 0 ? (
              <Empty>No jobs yet.</Empty>
            ) : (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.top_jobs}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#ffedd5" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "#78716c" }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={96}
                      tick={{ fontSize: 11, fill: "#78716c" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#fff7ed" }} />
                    <Bar dataKey="applicants" name="Applicants" fill="#f97316" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card title="Profile strength">
            <div className="flex items-center justify-between">
              <span className="text-sm text-stone-600">A complete profile attracts more applicants</span>
              <span className="text-sm font-bold text-orange-600">{completeness.percent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-orange-100">
              <div
                className="h-full rounded-full bg-orange-500 transition-all"
                style={{ width: `${completeness.percent}%` }}
              />
            </div>
            {completeness.missing.length > 0 ? (
              <ul className="m-0 mt-3 list-none p-0 text-xs text-stone-500">
                {completeness.missing.slice(0, 4).map((item) => (
                  <li key={item} className="py-0.5">
                    • {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 mt-3 text-xs text-emerald-600">Your profile is complete. Great work!</p>
            )}
            <Link to="/company/profile" className={`${linkSmall} mt-3 inline-block`}>
              Edit company profile
            </Link>
          </Card>
        </aside>
      </div>
    </CompanyLayout>
  );
};

export default CompanyHome;