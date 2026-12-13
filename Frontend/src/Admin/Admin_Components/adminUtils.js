import { useEffect } from "react";
import { API_URL } from "../../api";

export const assetUrl = (path) => (path && path.startsWith("/") ? `${API_URL}${path}` : path);

export const cardCls = "rounded-xl border border-slate-100 bg-white shadow-sm";

export const btnPrimary =
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-orange-500 bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";
export const btnOutline =
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
export const btnDanger =
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-red-600 bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60";
export const btnSuccess =
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-emerald-600 bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60";

export function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

// Calls /api/admin/... and returns parsed JSON. Sends the admin back to login when the session is gone.
export async function adminRequest(navigate, path, { method = "GET", body } = {}) {
  let res;

  try {
    res = await fetch(`${API_URL}/api/admin${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${localStorage.getItem("token")}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  if (res.status === 401) {
    clearSession();
    navigate("/login");
    throw new Error("Your session has expired. Please log in again");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(
      data.message ||
        (res.status === 404
          ? "The server does not have the admin routes yet. Update the backend and restart it."
          : `Request failed (${res.status})`)
    );
  }

  return data;
}

// Same as adminRequest but returns the raw response body as a Blob (used for private documents).
export async function adminFetchBlob(navigate, path) {
  let res;

  try {
    res = await fetch(`${API_URL}/api/admin${path}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  if (res.status === 401) {
    clearSession();
    navigate("/login");
    throw new Error("Your session has expired. Please log in again");
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Request failed (${res.status})`);
  }

  return res.blob();
}

export const timeAgo = (value) => {
  if (!value) return "";
  const seconds = Math.floor((new Date() - new Date(value)) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDate(value);
};

export const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "-";

export const formatMoney = (value) =>
  `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

// Auto-dismisses a { type, text } notice after a few seconds.
export function useNoticeTimeout(notice, setNotice) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice, setNotice]);
}