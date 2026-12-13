import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import AdminLayout from "../Admin_Components/AdminLayout";
import { adminRequest, btnOutline, cardCls, formatMoney, timeAgo } from "../Admin_Components/adminUtils";

const ACTIVITY_STYLES = {
  company_registered: { bg: "bg-sky-50", fg: "text-sky-600", d: "M3 21h18M5 21V7l7-4 7 4v14" },
  company_verified: { bg: "bg-emerald-50", fg: "text-emerald-600", d: "M5 13l4 4L19 7" },
  company_rejected: { bg: "bg-red-50", fg: "text-red-500", d: "M6 6l12 12M18 6L6 18" },
  post_reported: { bg: "bg-red-50", fg: "text-red-500", d: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" },
  contest_created: { bg: "bg-orange-50", fg: "text-orange-500", d: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" },
};

function StatCard({ label, value, note, noteTone = "text-emerald-600" }) {
  return (
    <div className={`${cardCls} px-5 py-4`}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="text-2xl font-bold text-slate-900">{value}</span>
        {note && <span className={`text-xs font-medium ${noteTone}`}>{note}</span>}
      </div>
    </div>
  );
}

function AttentionLink({ to, count, label, tone }) {
  return (
    <Link
      to={to}
      className={`flex items-center justify-between gap-3 rounded-xl border px-5 py-3 no-underline transition-colors ${
        count > 0 ? tone : "border-slate-100 bg-white text-slate-500"
      }`}
    >
      <span className="text-sm font-semibold">
        <span className="mr-2 text-lg font-bold">{count}</span>
        {label}
      </span>
      <span className="text-sm font-semibold">Review →</span>
    </Link>
  );
}

const tooltipStyle = { borderRadius: 8, border: "1px solid #f1f5f9", fontSize: 12 };
const axisTick = { fontSize: 10, fill: "#94a3b8", fontWeight: 600 };

export default function AdminHome() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    adminRequest(navigate, "/dashboard")
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, reloadKey]);

  let body;

  if (error) {
    body = (
      <div className={`${cardCls} p-10 text-center`}>
        <p className="m-0 mb-4 text-sm text-red-600">{error}</p>
        <button
          type="button"
          className={btnOutline}
          onClick={() => {
            setError("");
            setData(null);
            setReloadKey((k) => k + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  } else if (!data) {
    body = <p className="py-24 text-center text-sm text-slate-500">Loading dashboard...</p>;
  } else {
    const { stats, revenue, activity_chart: activityChart, recent_activity: recent } = data;

    body = (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total students"
            value={stats.students.total.toLocaleString()}
            note={stats.students.this_month > 0 ? `▲ ${stats.students.this_month} this month` : "No new this month"}
            noteTone={stats.students.this_month > 0 ? "text-emerald-600" : "text-slate-400"}
          />
          <StatCard
            label="Companies"
            value={stats.companies.total.toLocaleString()}
            note={stats.companies.this_month > 0 ? `▲ ${stats.companies.this_month} new` : "No new this month"}
            noteTone={stats.companies.this_month > 0 ? "text-emerald-600" : "text-slate-400"}
          />
          <StatCard
            label="Active contests"
            value={stats.active_contests}
            note={stats.active_contests > 0 ? "Ongoing" : "None running"}
            noteTone={stats.active_contests > 0 ? "text-orange-500" : "text-slate-400"}
          />
          <StatCard
            label="Premium users"
            value={stats.premium.total.toLocaleString()}
            note={stats.premium.this_month > 0 ? `▲ ${stats.premium.this_month} this month` : "No new this month"}
            noteTone={stats.premium.this_month > 0 ? "text-emerald-600" : "text-slate-400"}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <AttentionLink
            to="/admin/companies"
            count={stats.companies.pending}
            label={stats.companies.pending === 1 ? "company waiting for approval" : "companies waiting for approval"}
            tone="border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
          />
          <AttentionLink
            to="/admin/posts"
            count={stats.posts.reported}
            label={stats.posts.reported === 1 ? "reported post to review" : "reported posts to review"}
            tone="border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
          />
        </div>

        <section className={`${cardCls} p-6`}>
          <div className="flex items-start justify-between gap-4">
            <h2 className="m-0 text-sm font-bold text-slate-900">Monthly Revenue</h2>
            <div className="text-right">
              <div className="text-2xl font-extrabold text-orange-500">{formatMoney(revenue.this_month)}</div>
              <div className="text-[11px] text-slate-400">This month</div>
            </div>
          </div>
          <div className="mt-2 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenue.series} margin={{ top: 10, right: 8, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fb923c" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#fb923c" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis hide domain={[0, (max) => Math.max(max, 10)]} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [formatMoney(v), "Revenue"]} />
                <Area type="monotone" dataKey="value" stroke="#fb923c" strokeWidth={3} fill="url(#revenueFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <section className={`${cardCls} p-6 lg:col-span-3`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="m-0 text-sm font-bold text-slate-900">Platform Activity</h2>
                <p className="m-0 mt-0.5 text-[11px] text-slate-400">Submissions &amp; contests activity</p>
              </div>
              <span className="rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-500">
                Monthly
              </span>
            </div>
            <div className="mt-4 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityChart} margin={{ top: 10, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#fff7ed" }} />
                  <Bar dataKey="submissions" name="Submissions" fill="#fdba74" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="contests" name="Contests" fill="#fb923c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className={`${cardCls} p-6 lg:col-span-2`}>
            <h2 className="m-0 text-sm font-bold text-slate-900">Recent Activity</h2>
            {recent.length === 0 ? (
              <p className="m-0 mt-6 text-center text-sm text-slate-400">Nothing has happened yet.</p>
            ) : (
              <ul className="m-0 mt-4 flex list-none flex-col gap-4 p-0">
                {recent.map((item, index) => {
                  const style = ACTIVITY_STYLES[item.type] || ACTIVITY_STYLES.contest_created;

                  return (
                    <li key={`${item.type}-${index}`} className="flex items-center gap-3">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${style.bg} ${style.fg}`}>
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d={style.d} />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-slate-800">{item.title}</div>
                        <div className="truncate text-[11px] text-slate-400">
                          {item.detail} · {timeAgo(item.at)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    );
  }

  return <AdminLayout title="Dashboard Overview">{body}</AdminLayout>;
}