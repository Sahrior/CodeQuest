import { API_URL } from "../../api";

async function send(navigate, path, options) {
  let res;

  try {
    res = await fetch(`${API_URL}/api/company${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}`, ...options.headers },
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

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Request failed (${res.status})`);
  }

  return res;
}

// Calls /api/company/... and returns parsed JSON.
export async function companyRequest(navigate, path, { method = "GET", body } = {}) {
  const res = await send(navigate, path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

// CVs are private, so they are fetched with the token and then saved by the browser.
export async function downloadCv(navigate, applicationId, fileName) {
  const res = await send(navigate, `/applications/${applicationId}/cv`, {});
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "cv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}