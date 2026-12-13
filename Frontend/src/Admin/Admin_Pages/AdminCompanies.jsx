import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminLayout from "../Admin_Components/AdminLayout";
import { Avatar, Modal, StatusBadge, Toast } from "../Admin_Components/adminShared";
import { adminFetchBlob, adminRequest, btnDanger, btnOutline, btnSuccess, cardCls, formatDate, useNoticeTimeout } from "../Admin_Components/adminUtils";

const TABS = [
  { key: "", label: "All", count: "all" },
  { key: "pending", label: "Pending", count: "pending" },
  { key: "approved", label: "Approved", count: "approved" },
  { key: "rejected", label: "Rejected", count: "rejected" },
];

function Detail({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="m-0 mt-0.5 truncate text-sm text-slate-800">{children || "-"}</dd>
    </div>
  );
}

// Loads the private verification paper (needs the admin token, so it cannot be a plain link).
function DocumentViewer({ companyId, hasDocument }) {
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: hasDocument, url: null, type: "", error: "" });

  useEffect(() => {
    if (!hasDocument) return;

    let cancelled = false;
    let objectUrl = null;

    adminFetchBlob(navigate, `/companies/${companyId}/document`)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ loading: false, url: objectUrl, type: blob.type, error: "" });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, url: null, type: "", error: err.message });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [companyId, hasDocument, navigate]);

  if (!hasDocument) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-800">
        This company has not uploaded a verification document.
      </div>
    );
  }

  if (state.loading) {
    return <p className="py-10 text-center text-sm text-slate-500">Loading document...</p>;
  }

  if (state.error) {
    return <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-700">{state.error}</p>;
  }

  const isPdf = state.type === "application/pdf";

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        {isPdf ? (
          <iframe title="Verification document" src={state.url} className="block h-[420px] w-full border-0" />
        ) : (
          <img src={state.url} alt="Verification document" className="mx-auto block max-h-[420px] w-auto max-w-full object-contain" />
        )}
      </div>
      <a
        href={state.url}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-block text-xs font-semibold text-orange-600 hover:text-orange-700"
      >
        Open in a new tab ↗
      </a>
    </div>
  );
}

function CompanyModal({ companyId, onClose, onChanged, notify }) {
  const navigate = useNavigate();
  const [company, setCompany] = useState(null);
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    adminRequest(navigate, `/companies/${companyId}`)
      .then((data) => !cancelled && setCompany(data.company))
      .catch((err) => !cancelled && setError(err.message));

    return () => {
      cancelled = true;
    };
  }, [companyId, navigate]);

  const review = async (action) => {
    setBusy(true);

    try {
      const data = await adminRequest(navigate, `/companies/${companyId}/${action}`, {
        method: "POST",
        body: action === "reject" ? { reason } : undefined,
      });
      notify({ type: "ok", text: data.message });
      onChanged();
      onClose();
    } catch (err) {
      notify({ type: "error", text: err.message });
      setBusy(false);
    }
  };

  return (
    <Modal title="Company review" onClose={onClose} wide>
      {error ? (
        <p className="m-0 py-8 text-center text-sm text-red-600">{error}</p>
      ) : !company ? (
        <p className="m-0 py-8 text-center text-sm text-slate-500">Loading...</p>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <Avatar name={company.company_name} src={company.logo_url} size={56} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-bold text-slate-900">{company.company_name}</div>
              <div className="truncate text-sm text-slate-500">{company.email}</div>
            </div>
            <StatusBadge status={company.status} />
          </div>

          {company.status === "rejected" && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <strong>This account is banned.</strong> The company cannot log in or use the platform.
              {company.rejection_reason && <div className="mt-1">Reason: {company.rejection_reason}</div>}
            </div>
          )}

          <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Detail label="Industry">{company.industry}</Detail>
            <Detail label="Website">{company.website}</Detail>
            <Detail label="Contact email">{company.contact_email}</Detail>
            <Detail label="Phone">{company.contact_phone}</Detail>
            <Detail label="Registered">{formatDate(company.created_at)}</Detail>
            <Detail label="Jobs posted">{String(company.job_count)}</Detail>
            {company.verified_at && (
              <Detail label={company.status === "rejected" ? "Rejected on" : "Reviewed on"}>
                {formatDate(company.verified_at)}
                {company.reviewed_by ? ` by ${company.reviewed_by}` : ""}
              </Detail>
            )}
          </dl>

          <div>
            <h3 className="m-0 mb-2 text-sm font-bold text-slate-900">Submitted verification paper</h3>
            <DocumentViewer companyId={company.company_id} hasDocument={company.has_document} />
          </div>

          {rejecting ? (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
              <p className="m-0 text-sm font-semibold text-red-700">
                Reject {company.company_name}? Its account will be banned and its open jobs will be closed.
              </p>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Reason for rejection (optional)"
                className="mt-3 w-full resize-none rounded-lg border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
              />
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" className={btnOutline} disabled={busy} onClick={() => setRejecting(false)}>
                  Cancel
                </button>
                <button type="button" className={btnDanger} disabled={busy} onClick={() => review("reject")}>
                  {busy ? "Rejecting..." : "Reject & ban company"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" className={btnOutline} onClick={onClose}>
                Close
              </button>
              {company.status !== "rejected" && (
                <button type="button" className={btnDanger} disabled={busy} onClick={() => setRejecting(true)}>
                  Reject
                </button>
              )}
              {company.status !== "approved" && (
                <button type="button" className={btnSuccess} disabled={busy} onClick={() => review("approve")}>
                  {busy ? "Saving..." : company.status === "rejected" ? "Approve & lift ban" : "Approve"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function AdminCompanies() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(null);

  useNoticeTimeout(notice, setNotice);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (debounced) params.set("q", debounced);

    adminRequest(navigate, `/companies?${params}`)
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
  }, [status, debounced, reloadKey, navigate]);

  const closeModal = useCallback(() => setSelected(null), []);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  return (
    <AdminLayout title="Companies">
      <Toast notice={notice} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setData(null);
                setStatus(tab.key);
              }}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${
                status === tab.key
                  ? "border-orange-500 bg-orange-500 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
              {data && <span className="ml-1.5 opacity-80">{data.counts[tab.count]}</span>}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 sm:w-64"
        />
      </div>

      {error ? (
        <div className={`${cardCls} p-10 text-center`}>
          <p className="m-0 mb-4 text-sm text-red-600">{error}</p>
          <button type="button" className={btnOutline} onClick={reload}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <p className="py-20 text-center text-sm text-slate-500">Loading companies...</p>
      ) : data.companies.length === 0 ? (
        <div className={`${cardCls} p-12 text-center`}>
          <p className="m-0 text-sm font-semibold text-slate-800">No companies found</p>
          <p className="m-0 mt-1 text-xs text-slate-500">
            {status === "pending" && !debounced ? "Nothing is waiting for approval right now." : "Try another filter or search."}
          </p>
        </div>
      ) : (
        <div className={`${cardCls} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Industry</th>
                  <th className="px-5 py-3">Registered</th>
                  <th className="px-5 py-3">Paper</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {data.companies.map((c) => (
                  <tr key={c.company_id} className="border-b border-slate-50 last:border-0 hover:bg-orange-50/40">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={c.company_name} src={c.logo_url} size={36} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">{c.company_name}</div>
                          <div className="truncate text-xs text-slate-500">{c.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-600">{c.industry || "-"}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-sm text-slate-600">{formatDate(c.created_at)}</td>
                    <td className="px-5 py-3 text-xs font-semibold">
                      {c.has_document ? (
                        <span className="text-emerald-600">Submitted</span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button type="button" className={btnOutline} onClick={() => setSelected(c.company_id)}>
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected && (
        <CompanyModal companyId={selected} onClose={closeModal} onChanged={reload} notify={setNotice} />
      )}
    </AdminLayout>
  );
}