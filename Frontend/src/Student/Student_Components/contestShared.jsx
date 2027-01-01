import { useEffect, useState } from "react";
import { API_URL } from "../../api";

// Calls /api/student/... and returns parsed JSON. Sends the student to login when the session is gone.
export async function studentRequest(navigate, path, { method = "GET", body } = {}) {
  let res;

  try {
    res = await fetch(`${API_URL}/api/student${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${localStorage.getItem("token")}`,
        // a file upload (FormData) sets its own content type
        ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  if (res.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
    throw new Error("Your session has expired. Please log in again");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);

  return data;
}

export const VERDICTS = {
  pending: { label: "In queue...", cls: "bg-stone-100 text-stone-600" },
  accepted: { label: "Accepted", cls: "bg-emerald-100 text-emerald-700" },
  wrong_answer: { label: "Wrong answer", cls: "bg-red-100 text-red-600" },
  time_limit: { label: "Time limit exceeded", cls: "bg-amber-100 text-amber-700" },
  memory_limit: { label: "Memory limit exceeded", cls: "bg-amber-100 text-amber-700" },
  runtime_error: { label: "Runtime error", cls: "bg-rose-100 text-rose-700" },
  compile_error: { label: "Compilation error", cls: "bg-slate-200 text-slate-700" },
  internal_error: { label: "Judge error", cls: "bg-slate-200 text-slate-700" },
};

export function VerdictBadge({ verdict, failedTest, blocked, aiScore }) {
  if (blocked) {
    return (
      <span className="rounded-lg bg-red-100 px-2 py-1 text-xs font-semibold text-red-700">
        Blocked: {Number(aiScore).toFixed(1)}% AI likelihood. Not counted, pending review
      </span>
    );
  }
  const v = VERDICTS[verdict] || VERDICTS.pending;
  const showTest = failedTest && ["wrong_answer", "time_limit", "memory_limit", "runtime_error"].includes(verdict);

  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${v.cls}`}>
      {v.label}
      {showTest ? ` on test ${failedTest}` : ""}
    </span>
  );
}

export const STATE_STYLES = {
  live: "bg-emerald-100 text-emerald-700",
  upcoming: "bg-sky-100 text-sky-700",
  ended: "bg-stone-100 text-stone-600",
};

export function StateBadge({ state }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATE_STYLES[state] || STATE_STYLES.ended}`}
    >
      {state === "live" ? "● Live" : state}
    </span>
  );
}

export const JOB_TYPE_LABELS = {
  full_time: "Full-time",
  part_time: "Part-time",
  internship: "Internship",
  contract: "Contract",
};

// marks a contest that belongs to a job post
export function HiringBadge({ company }) {
  return (
    <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
      Hiring{company ? ` · ${company}` : ""}
    </span>
  );
}

export const formatDateTime = (value) =>
  new Date(value).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export const formatDuration = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ") || "0m";
};

export const formatCountdown = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d > 0 ? `${d}d ` : ""}${pad(h)}:${pad(m)}:${pad(s)}`;
};

// Re-renders every second. `offsetMs` = server time minus browser time, so a wrong PC clock does not matter.
export function useNow(offsetMs = 0) {
  const [now, setNow] = useState(() => Date.now() + offsetMs);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offsetMs), 1000);
    return () => clearInterval(timer);
  }, [offsetMs]);

  return now;
}

export const RATING_COLOR = (rating) =>
  rating >= 2100 ? "#dc2626" : rating >= 1600 ? "#2563eb" : rating >= 1200 ? "#16a34a" : "#78716c";

export const inputCls =
  "rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-200";
export const btnSolid =
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-orange-500 bg-orange-500 px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";
export const btnGhost =
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-orange-200 bg-white px-4 py-2 text-sm font-semibold text-orange-600 no-underline hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-60";