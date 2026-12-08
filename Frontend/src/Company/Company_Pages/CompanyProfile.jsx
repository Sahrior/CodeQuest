import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, LogoAvatar, btnDanger, btnOutline, btnSolid } from "../Company_Components/companyShared";
import { API_URL } from "../../api";

const SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];
const INDUSTRIES = ["Software", "Fintech", "E-commerce", "Education", "Cloud", "Data", "Healthcare", "Other"];

const SERVICE_ICONS = ["💻", "📱", "🎨", "☁️", "🔒", "📊", "🤖", "🛠️", "🚀", "🌐"];
const TEAM_ICONS = ["👤", "👩", "👨", "🧑", "⭐"];
const ACHIEVEMENT_ICONS = ["✅", "😊", "🌍", "🏆", "⭐", "📈", "🚀"];

const SECTIONS = [
  { id: "basics", label: "Company identity" },
  { id: "about", label: "About us" },
  { id: "mission", label: "Mission and values" },
  { id: "services", label: "Services" },
  { id: "story", label: "Company story" },
  { id: "team", label: "Team and leadership" },
  { id: "achievements", label: "Achievements" },
  { id: "testimonials", label: "Testimonials" },
  { id: "why", label: "Why choose us" },
  { id: "details", label: "Company details" },
  { id: "contact", label: "Contact and links" },
  { id: "privacy", label: "Privacy" },
  { id: "verification", label: "Verification" },
  { id: "security", label: "Security" },
];

const EMPTY_FORM = {
  name: "",
  tagline: "",
  short_intro: "",
  description: "",
  mission: "",
  vision: "",
  story: "",
  website: "",
  industry: "",
  company_size: "",
  headquarters: "",
  founded_year: "",
  tech_stack: [],
  culture: "",
  benefits: "",
  contact_email: "",
  contact_phone: "",
  linkedin_url: "",
  github_url: "",
  twitter_url: "",
  is_public: true,
  core_values: [],
  why_choose_us: [],
  services: [],
  team_members: [],
  achievements: [],
  testimonials: [],
};

const EMPTY_ITEMS = {
  service: { icon: "💻", title: "", description: "", requirements: "" },
  member: { icon: "👤", position: "", name: "", title: "", bio: "" },
  achievement: { icon: "✅", text: "" },
  testimonial: { rating: 5, quote: "", author: "", role: "" },
};

const toForm = (profile) => {
  const form = {};
  Object.keys(EMPTY_FORM).forEach((key) => {
    form[key] = profile[key] ?? EMPTY_FORM[key];
  });
  form.founded_year = profile.founded_year ? String(profile.founded_year) : "";
  return form;
};

const normalizeUrl = (value) => {
  const text = value.trim();
  if (!text) return "";
  return /^https?:\/\//i.test(text) ? text : `https://${text}`;
};

const buildPayload = (form) => ({
  ...form,
  website: normalizeUrl(form.website),
  linkedin_url: normalizeUrl(form.linkedin_url),
  github_url: normalizeUrl(form.github_url),
  twitter_url: normalizeUrl(form.twitter_url),
  founded_year: form.founded_year.trim(),
});

const syncStoredName = (name) => {
  try {
    const stored = JSON.parse(localStorage.getItem("user"));
    localStorage.setItem("user", JSON.stringify({ ...stored, name }));
  } catch {
    // nothing to update
  }
};

const request = async (navigate, path, { method = "GET", json, body } = {}) => {
  const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
  if (json) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(`${API_URL}/api/company${path}`, {
      method,
      headers,
      body: json ? JSON.stringify(json) : body,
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

  if (!res.ok) {
    const error = new Error(
      data.message ||
        (res.status === 404
          ? "The server does not have the company routes yet. Update the backend files and restart it."
          : `Request failed (${res.status})`)
    );
    error.fields = data.errors || {};
    throw error;
  }

  return data;
};

const inputClass = (hasError) =>
  `w-full rounded-lg border bg-white px-3 py-2 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:ring-2 ${
    hasError
      ? "border-red-300 focus:border-red-400 focus:ring-red-100"
      : "border-orange-200 focus:border-orange-400 focus:ring-orange-100"
  }`;

const iconButton =
  "grid h-8 w-8 cursor-pointer place-items-center rounded-md border border-orange-200 bg-white p-0 text-sm text-stone-600 hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-40";

function Field({ label, hint, error, counter, children }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label className="text-sm font-medium text-stone-800">{label}</label>
        {counter && <span className="text-xs text-stone-400">{counter}</span>}
      </div>
      {children}
      {error ? (
        <p className="m-0 mt-1 text-xs text-red-600">{error}</p>
      ) : (
        hint && <p className="m-0 mt-1 text-xs text-stone-500">{hint}</p>
      )}
    </div>
  );
}

function TagInput({ label, hint, value, onChange, error }) {
  const [draft, setDraft] = useState("");

  const add = (raw) => {
    const text = raw.trim();
    if (!text) return;

    const exists = value.some((item) => item.toLowerCase() === text.toLowerCase());
    if (!exists && value.length < 20 && text.length <= 40) onChange([...value, text]);
    setDraft("");
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <Field label={label} hint={hint} error={error} counter={`${value.length}/20`}>
      <div
        className={`flex flex-wrap items-center gap-1.5 rounded-lg border bg-white p-2 focus-within:ring-2 ${
          error
            ? "border-red-300 focus-within:border-red-400 focus-within:ring-red-100"
            : "border-orange-200 focus-within:border-orange-400 focus-within:ring-orange-100"
        }`}
      >
        {value.map((item) => (
          <span
            key={item}
            className="flex items-center gap-1 rounded-full bg-orange-100 py-1 pl-2.5 pr-1.5 text-xs font-medium text-orange-700"
          >
            {item}
            <button
              type="button"
              onClick={() => onChange(value.filter((v) => v !== item))}
              className="cursor-pointer border-0 bg-transparent p-0 px-1 text-sm leading-none text-orange-500 hover:text-orange-800"
              aria-label={`Remove ${item}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(draft)}
          placeholder={value.length === 0 ? "Type and press Enter" : "Add more"}
          className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-1 text-sm text-stone-900 outline-none placeholder:text-stone-400"
        />
      </div>
    </Field>
  );
}

function StringList({ items, onChange, max = 12, placeholder, addLabel, error }) {
  const update = (index, value) => onChange(items.map((item, i) => (i === index ? value : item)));

  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            value={item}
            onChange={(e) => update(index, e.target.value)}
            maxLength={120}
            placeholder={placeholder}
            className={inputClass(false)}
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
            aria-label="Remove item"
            className={iconButton}
          >
            ×
          </button>
        </div>
      ))}
      {error && <p className="m-0 text-xs text-red-600">{error}</p>}
      {items.length < max && (
        <button type="button" onClick={() => onChange([...items, ""])} className={`${btnOutline} self-start`}>
          {addLabel}
        </button>
      )}
    </div>
  );
}

function ItemList({ items, onChange, emptyItem, max = 12, addLabel, emptyText, children }) {
  const update = (index, changes) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...changes } : item)));

  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && <p className="m-0 text-sm text-stone-500">{emptyText}</p>}

      {items.map((item, index) => (
        <div key={index} className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500">#{index + 1}</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label="Move up"
                className={iconButton}
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === items.length - 1}
                aria-label="Move down"
                className={iconButton}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
                aria-label="Remove"
                className={`${iconButton} text-red-600`}
              >
                ×
              </button>
            </div>
          </div>
          {children(item, index, (changes) => update(index, changes))}
        </div>
      ))}

      {items.length < max && (
        <button
          type="button"
          onClick={() => onChange([...items, { ...emptyItem }])}
          className={`${btnOutline} self-start`}
        >
          {addLabel}
        </button>
      )}
    </div>
  );
}

function IconPicker({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((icon) => (
        <button
          key={icon}
          type="button"
          onClick={() => onChange(icon)}
          aria-pressed={value === icon}
          className={`h-9 w-9 cursor-pointer rounded-lg border p-0 text-lg ${
            value === icon ? "border-orange-500 bg-orange-100" : "border-orange-200 bg-white hover:bg-orange-50"
          }`}
        >
          {icon}
        </button>
      ))}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 8))}
        aria-label="Custom icon"
        className="h-9 w-16 rounded-lg border border-orange-200 bg-white px-2 text-center text-lg outline-none focus:border-orange-400"
      />
    </div>
  );
}

function RatingPicker({ value, onChange }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} star${star === 1 ? "" : "s"}`}
          onClick={() => onChange(star)}
          className={`cursor-pointer border-0 bg-transparent p-0 text-2xl leading-none ${
            star <= value ? "text-amber-400" : "text-stone-300"
          }`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, label, description }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-sm font-semibold text-stone-900">{label}</div>
        <div className="mt-0.5 text-xs leading-relaxed text-stone-500">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border-0 p-0 transition-colors ${
          checked ? "bg-orange-500" : "bg-stone-300"
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

const CompanyProfile = () => {
  const navigate = useNavigate();
  const logoInput = useRef(null);
  const documentInput = useRef(null);

  const [account, setAccount] = useState(null);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [documentBusy, setDocumentBusy] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");

  const dirty = Boolean(form && saved) && JSON.stringify(form) !== JSON.stringify(saved);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/login");
      return;
    }

    let cancelled = false;

    request(navigate, "/me/profile")
      .then((data) => {
        if (cancelled) return;
        const initial = toForm(data.profile);
        setAccount(data.profile);
        setForm(initial);
        setSaved(initial);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!form || !account) {
    return (
      <CompanyLayout title="Company profile">
        <p className="py-24 text-center text-sm text-stone-500">{loadError || "Loading your profile..."}</p>
      </CompanyLayout>
    );
  }

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      const next = { ...current };
      let changed = false;

      Object.keys(next).forEach((errorKey) => {
        if (errorKey === key || errorKey.startsWith(`${key}.`)) {
          delete next[errorKey];
          changed = true;
        }
      });

      return changed ? next : current;
    });
  };

  const text = (key) => ({
    value: form[key],
    onChange: (e) => setField(key, e.target.value),
  });

  const error = (key) => fieldErrors[key];

  const checks = [
    { label: "Upload your company logo", done: Boolean(account.logo_url) },
    { label: "Add a tagline", done: Boolean(form.tagline.trim()) },
    { label: "Write the about section", done: Boolean(form.description.trim()) },
    { label: "Add your mission and vision", done: Boolean(form.mission.trim() && form.vision.trim()) },
    { label: "Add at least one service", done: form.services.some((s) => s.title.trim()) },
    { label: "Add a team member", done: form.team_members.some((m) => m.name.trim()) },
    {
      label: "Add your location and company size",
      done: Boolean(form.headquarters.trim() && form.company_size),
    },
    {
      label: "Add contact details",
      done: Boolean(form.contact_email.trim() || form.contact_phone.trim() || form.website.trim()),
    },
    { label: "Upload your verification document", done: account.has_document },
  ];
  const completeness = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
  const missing = checks.filter((c) => !c.done).slice(0, 3);

  const industries =
    form.industry && !INDUSTRIES.includes(form.industry) ? [form.industry, ...INDUSTRIES] : INDUSTRIES;

  const onSave = async (e) => {
    e.preventDefault();
    if (!dirty || saving) return;

    setSaving(true);
    setFieldErrors({});

    try {
      const data = await request(navigate, "/me/profile", { method: "PUT", json: buildPayload(form) });
      const fresh = toForm(data.profile);
      setAccount((current) => ({ ...current, ...data.profile }));
      setForm(fresh);
      setSaved(fresh);
      syncStoredName(data.profile.name);
      setNotice({ type: "ok", text: "Company profile updated" });
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length > 0) setFieldErrors(err.fields);
      setNotice({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const onDiscard = () => {
    setForm(saved);
    setFieldErrors({});
  };

  const onPickLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setNotice({ type: "error", text: "Please choose a JPG, PNG or WebP image" });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: "error", text: "The logo must be 2 MB or smaller" });
      return;
    }

    setLogoBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const data = await request(navigate, "/me/logo", { method: "POST", body });
      setAccount((current) => ({ ...current, logo_url: data.logo_url }));
      setNotice({ type: "ok", text: "Logo updated" });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setLogoBusy(false);
    }
  };

  const onRemoveLogo = async () => {
    setLogoBusy(true);
    try {
      await request(navigate, "/me/logo", { method: "DELETE" });
      setAccount((current) => ({ ...current, logo_url: null }));
      setNotice({ type: "ok", text: "Logo removed" });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setLogoBusy(false);
    }
  };

  const onPickDocument = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      setNotice({ type: "error", text: "Please choose a PDF, JPG or PNG file" });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setNotice({ type: "error", text: "The document must be 10 MB or smaller" });
      return;
    }

    setDocumentBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const data = await request(navigate, "/me/document", { method: "POST", body });
      setAccount((current) => ({ ...current, has_document: true }));
      setNotice({ type: "ok", text: data.message });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setDocumentBusy(false);
    }
  };

  const onChangePassword = async (e) => {
    e.preventDefault();
    setPwError("");

    if (pw.next.length < 8) {
      setPwError("New password must be at least 8 characters");
      return;
    }

    if (pw.next !== pw.confirm) {
      setPwError("The new passwords do not match");
      return;
    }

    setPwBusy(true);
    try {
      await request(navigate, "/me/password", {
        method: "PUT",
        json: { current_password: pw.current, new_password: pw.next },
      });
      setPw({ current: "", next: "", confirm: "" });
      setNotice({ type: "ok", text: "Password updated" });
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  };

  const layoutCompany = {
    name: form.name || account.name,
    logo_url: account.logo_url,
    is_verified: account.is_verified,
  };

  return (
    <CompanyLayout title="Company profile" company={layoutCompany}>
      {notice && (
        <div
          role="status"
          className={`fixed right-5 top-20 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      <p className="m-0 mb-5 text-sm text-stone-500">
        This is what students see before they apply to your jobs. Only the company name is required, everything
        else is optional.
      </p>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_230px]">
        <div className="flex min-w-0 flex-col gap-5">
          <form id="company-form" onSubmit={onSave} className="flex min-w-0 flex-col gap-5" noValidate>
            <Card id="basics" title="Company identity">
              <div className="flex flex-wrap items-center gap-5">
                <LogoAvatar name={form.name || account.name} src={account.logo_url} size={88} />
                <div>
                  <input
                    ref={logoInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={onPickLogo}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => logoInput.current?.click()}
                      disabled={logoBusy}
                      className={btnSolid}
                    >
                      {logoBusy ? "Working..." : account.logo_url ? "Change logo" : "Upload company logo"}
                    </button>
                    {account.logo_url && (
                      <button type="button" onClick={onRemoveLogo} disabled={logoBusy} className={btnDanger}>
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="m-0 mt-2 text-xs text-stone-500">
                    JPG, PNG or WebP, up to 2 MB. A square logo looks best. Saved as soon as you upload it.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4">
                <Field label="Company name" error={error("name")}>
                  <input {...text("name")} placeholder="Your company name" className={inputClass(error("name"))} />
                </Field>
                <Field
                  label="Tagline"
                  hint="A short line under your name, like 'Building Smart Digital Solutions'."
                  error={error("tagline")}
                  counter={`${form.tagline.length}/200`}
                >
                  <input
                    {...text("tagline")}
                    maxLength={200}
                    placeholder="What do you do in one line?"
                    className={inputClass(error("tagline"))}
                  />
                </Field>
                <Field
                  label="Short introduction"
                  hint="One or two sentences shown at the top of your page."
                  error={error("short_intro")}
                  counter={`${form.short_intro.length}/500`}
                >
                  <textarea
                    {...text("short_intro")}
                    maxLength={500}
                    rows={3}
                    placeholder="We are a technology-driven company focused on..."
                    className={`${inputClass(error("short_intro"))} resize-y`}
                  />
                </Field>
              </div>
            </Card>

            <Card id="about" title="About us">
              <Field label="Company description" error={error("description")} counter={`${form.description.length}/3000`}>
                <textarea
                  {...text("description")}
                  maxLength={3000}
                  rows={6}
                  placeholder="Tell students who you are, what you build and who you build it for."
                  className={`${inputClass(error("description"))} resize-y`}
                />
              </Field>
            </Card>

            <Card id="mission" title="Mission, vision and core values">
              <div className="flex flex-col gap-4">
                <Field label="Mission" error={error("mission")} counter={`${form.mission.length}/1000`}>
                  <textarea
                    {...text("mission")}
                    maxLength={1000}
                    rows={3}
                    placeholder="What are you here to do?"
                    className={`${inputClass(error("mission"))} resize-y`}
                  />
                </Field>
                <Field label="Vision" error={error("vision")} counter={`${form.vision.length}/1000`}>
                  <textarea
                    {...text("vision")}
                    maxLength={1000}
                    rows={3}
                    placeholder="Where do you want to be in the future?"
                    className={`${inputClass(error("vision"))} resize-y`}
                  />
                </Field>
                <Field label="Core values" hint="Up to 12 values." error={error("core_values")}>
                  <StringList
                    items={form.core_values}
                    onChange={(list) => setField("core_values", list)}
                    placeholder="e.g. Integrity & Transparency"
                    addLabel="Add a value"
                  />
                </Field>
              </div>
            </Card>

            <Card
              id="services"
              title="Services / what we do"
              subtitle="Up to 12 services. The requirements text is shown when a student clicks View Requirement."
            >
              <ItemList
                items={form.services}
                onChange={(list) => setField("services", list)}
                emptyItem={EMPTY_ITEMS.service}
                addLabel="Add a service"
                emptyText="No services yet."
              >
                {(item, index, update) => (
                  <div className="flex flex-col gap-3">
                    <IconPicker value={item.icon} onChange={(icon) => update({ icon })} options={SERVICE_ICONS} />
                    <Field label="Title" error={error(`services.${index}.title`)}>
                      <input
                        value={item.title}
                        onChange={(e) => update({ title: e.target.value })}
                        maxLength={80}
                        placeholder="e.g. Web Development"
                        className={inputClass(error(`services.${index}.title`))}
                      />
                    </Field>
                    <Field label="Description" error={error(`services.${index}.description`)}>
                      <textarea
                        value={item.description}
                        onChange={(e) => update({ description: e.target.value })}
                        maxLength={300}
                        rows={2}
                        placeholder="One or two sentences"
                        className={`${inputClass(error(`services.${index}.description`))} resize-y`}
                      />
                    </Field>
                    <Field label="Requirements (optional)" error={error(`services.${index}.requirements`)}>
                      <textarea
                        value={item.requirements}
                        onChange={(e) => update({ requirements: e.target.value })}
                        maxLength={1000}
                        rows={2}
                        placeholder="What do clients or candidates need to provide?"
                        className={`${inputClass(error(`services.${index}.requirements`))} resize-y`}
                      />
                    </Field>
                  </div>
                )}
              </ItemList>
            </Card>

            <Card id="story" title="Company story / history">
              <Field label="Your story" error={error("story")} counter={`${form.story.length}/3000`}>
                <textarea
                  {...text("story")}
                  maxLength={3000}
                  rows={5}
                  placeholder="When and why was the company started?"
                  className={`${inputClass(error("story"))} resize-y`}
                />
              </Field>
            </Card>

            <Card id="team" title="Team and leadership" subtitle="Up to 12 people.">
              <ItemList
                items={form.team_members}
                onChange={(list) => setField("team_members", list)}
                emptyItem={EMPTY_ITEMS.member}
                addLabel="Add a team member"
                emptyText="No team members yet."
              >
                {(item, index, update) => (
                  <div className="flex flex-col gap-3">
                    <IconPicker value={item.icon} onChange={(icon) => update({ icon })} options={TEAM_ICONS} />
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <Field label="Position" error={error(`team_members.${index}.position`)}>
                        <input
                          value={item.position}
                          onChange={(e) => update({ position: e.target.value })}
                          maxLength={80}
                          placeholder="e.g. Founder & CEO"
                          className={inputClass(error(`team_members.${index}.position`))}
                        />
                      </Field>
                      <Field label="Name" error={error(`team_members.${index}.name`)}>
                        <input
                          value={item.name}
                          onChange={(e) => update({ name: e.target.value })}
                          maxLength={100}
                          placeholder="Full name"
                          className={inputClass(error(`team_members.${index}.name`))}
                        />
                      </Field>
                    </div>
                    <Field label="Role description" error={error(`team_members.${index}.title`)}>
                      <input
                        value={item.title}
                        onChange={(e) => update({ title: e.target.value })}
                        maxLength={120}
                        placeholder="e.g. Founder & Lead Software Engineer"
                        className={inputClass(error(`team_members.${index}.title`))}
                      />
                    </Field>
                    <Field label="Short bio" error={error(`team_members.${index}.bio`)}>
                      <textarea
                        value={item.bio}
                        onChange={(e) => update({ bio: e.target.value })}
                        maxLength={500}
                        rows={2}
                        placeholder="Experience and expertise"
                        className={`${inputClass(error(`team_members.${index}.bio`))} resize-y`}
                      />
                    </Field>
                  </div>
                )}
              </ItemList>
            </Card>

            <Card id="achievements" title="Achievements and stats" subtitle="Numbers that show your track record.">
              <ItemList
                items={form.achievements}
                onChange={(list) => setField("achievements", list)}
                emptyItem={EMPTY_ITEMS.achievement}
                addLabel="Add an achievement"
                emptyText="No achievements yet."
              >
                {(item, index, update) => (
                  <div className="flex flex-col gap-3">
                    <IconPicker value={item.icon} onChange={(icon) => update({ icon })} options={ACHIEVEMENT_ICONS} />
                    <Field label="Text" error={error(`achievements.${index}.text`)}>
                      <input
                        value={item.text}
                        onChange={(e) => update({ text: e.target.value })}
                        maxLength={120}
                        placeholder="e.g. 120+ Projects Completed"
                        className={inputClass(error(`achievements.${index}.text`))}
                      />
                    </Field>
                  </div>
                )}
              </ItemList>
            </Card>

            <Card id="testimonials" title="Testimonials" subtitle="What clients say about you.">
              <ItemList
                items={form.testimonials}
                onChange={(list) => setField("testimonials", list)}
                emptyItem={EMPTY_ITEMS.testimonial}
                addLabel="Add a testimonial"
                emptyText="No testimonials yet."
              >
                {(item, index, update) => (
                  <div className="flex flex-col gap-3">
                    <RatingPicker value={Number(item.rating) || 5} onChange={(rating) => update({ rating })} />
                    <Field label="Quote" error={error(`testimonials.${index}.quote`)}>
                      <textarea
                        value={item.quote}
                        onChange={(e) => update({ quote: e.target.value })}
                        maxLength={500}
                        rows={2}
                        placeholder="What did they say?"
                        className={`${inputClass(error(`testimonials.${index}.quote`))} resize-y`}
                      />
                    </Field>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <Field label="Author" error={error(`testimonials.${index}.author`)}>
                        <input
                          value={item.author}
                          onChange={(e) => update({ author: e.target.value })}
                          maxLength={100}
                          placeholder="e.g. John Miller"
                          className={inputClass(error(`testimonials.${index}.author`))}
                        />
                      </Field>
                      <Field label="Role and company" error={error(`testimonials.${index}.role`)}>
                        <input
                          value={item.role}
                          onChange={(e) => update({ role: e.target.value })}
                          maxLength={120}
                          placeholder="e.g. CEO, StartupHub"
                          className={inputClass(error(`testimonials.${index}.role`))}
                        />
                      </Field>
                    </div>
                  </div>
                )}
              </ItemList>
            </Card>

            <Card id="why" title="Why choose us?" subtitle="Up to 12 reasons.">
              <StringList
                items={form.why_choose_us}
                onChange={(list) => setField("why_choose_us", list)}
                placeholder="e.g. On-time Delivery"
                addLabel="Add a reason"
                error={error("why_choose_us")}
              />
            </Card>

            <Card id="details" title="Company details">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Website" error={error("website")}>
                  <input
                    {...text("website")}
                    placeholder="https://yourcompany.com"
                    className={inputClass(error("website"))}
                  />
                </Field>
                <Field label="Industry" error={error("industry")}>
                  <select
                    value={form.industry}
                    onChange={(e) => setField("industry", e.target.value)}
                    className={inputClass(error("industry"))}
                  >
                    <option value="">Select industry</option>
                    {industries.map((industry) => (
                      <option key={industry} value={industry}>
                        {industry}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Company size" error={error("company_size")}>
                  <select
                    value={form.company_size}
                    onChange={(e) => setField("company_size", e.target.value)}
                    className={inputClass(error("company_size"))}
                  >
                    <option value="">Select size</option>
                    {SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size} employees
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Founded in" error={error("founded_year")}>
                  <input
                    {...text("founded_year")}
                    type="number"
                    min="1800"
                    max={new Date().getFullYear()}
                    placeholder="e.g. 2023"
                    className={inputClass(error("founded_year"))}
                  />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Headquarters" error={error("headquarters")}>
                    <input
                      {...text("headquarters")}
                      placeholder="City, Country"
                      className={inputClass(error("headquarters"))}
                    />
                  </Field>
                </div>
                <div className="md:col-span-2">
                  <TagInput
                    label="Tech stack"
                    hint="The technologies your team works with."
                    value={form.tech_stack}
                    onChange={(list) => setField("tech_stack", list)}
                    error={error("tech_stack")}
                  />
                </div>
                <div className="md:col-span-2">
                  <Field label="Culture" error={error("culture")} counter={`${form.culture.length}/2000`}>
                    <textarea
                      {...text("culture")}
                      maxLength={2000}
                      rows={3}
                      placeholder="What is it like to work with you?"
                      className={`${inputClass(error("culture"))} resize-y`}
                    />
                  </Field>
                </div>
                <div className="md:col-span-2">
                  <Field label="Benefits" error={error("benefits")} counter={`${form.benefits.length}/2000`}>
                    <textarea
                      {...text("benefits")}
                      maxLength={2000}
                      rows={3}
                      placeholder="Perks and benefits for employees"
                      className={`${inputClass(error("benefits"))} resize-y`}
                    />
                  </Field>
                </div>
              </div>
            </Card>

            <Card id="contact" title="Contact and links">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Contact email" error={error("contact_email")}>
                  <input
                    {...text("contact_email")}
                    placeholder="hiring@company.com"
                    className={inputClass(error("contact_email"))}
                  />
                </Field>
                <Field label="Phone" error={error("contact_phone")}>
                  <input
                    {...text("contact_phone")}
                    placeholder="+880 1XXX XXXXXX"
                    className={inputClass(error("contact_phone"))}
                  />
                </Field>
                <Field label="LinkedIn" error={error("linkedin_url")}>
                  <input
                    {...text("linkedin_url")}
                    placeholder="https://linkedin.com/company/..."
                    className={inputClass(error("linkedin_url"))}
                  />
                </Field>
                <Field label="GitHub" error={error("github_url")}>
                  <input
                    {...text("github_url")}
                    placeholder="https://github.com/..."
                    className={inputClass(error("github_url"))}
                  />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Twitter / X" error={error("twitter_url")}>
                    <input
                      {...text("twitter_url")}
                      placeholder="https://x.com/..."
                      className={inputClass(error("twitter_url"))}
                    />
                  </Field>
                </div>
              </div>
            </Card>

            <Card id="privacy" title="Privacy">
              <Toggle
                checked={form.is_public}
                onChange={(value) => setField("is_public", value)}
                label="Public company page"
                description="Let students see your company page before they apply to your jobs. Turn it off to hide it."
              />
            </Card>
          </form>

          <Card
            id="verification"
            title="Verification"
            subtitle="An admin checks every company before it can post jobs."
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      account.is_verified ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {account.is_verified ? "Verified" : "Pending verification"}
                  </span>
                  <span className="text-sm text-stone-700">
                    {account.has_document ? "Document uploaded" : "No document uploaded yet"}
                  </span>
                </div>
                <p className="m-0 mt-1 text-xs text-stone-500">
                  Upload your business license or tax ID (PDF, JPG or PNG, up to 10 MB). Only admins can see it.
                </p>
              </div>
              <div>
                <input
                  ref={documentInput}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  onChange={onPickDocument}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => documentInput.current?.click()}
                  disabled={documentBusy}
                  className={btnOutline}
                >
                  {documentBusy ? "Uploading..." : account.has_document ? "Replace document" : "Upload document"}
                </button>
              </div>
            </div>
          </Card>

          <Card id="security" title="Security" subtitle="Choose a new password of at least 8 characters.">
            <form onSubmit={onChangePassword} className="grid grid-cols-1 gap-4 md:grid-cols-2" noValidate>
              <div className="md:col-span-2">
                <Field label="Current password">
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={pw.current}
                    onChange={(e) => setPw((c) => ({ ...c, current: e.target.value }))}
                    className={inputClass(false)}
                  />
                </Field>
              </div>
              <Field label="New password">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={pw.next}
                  onChange={(e) => setPw((c) => ({ ...c, next: e.target.value }))}
                  className={inputClass(false)}
                />
              </Field>
              <Field label="Confirm new password">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={pw.confirm}
                  onChange={(e) => setPw((c) => ({ ...c, confirm: e.target.value }))}
                  className={inputClass(false)}
                />
              </Field>
              {pwError && <p className="m-0 text-sm text-red-600 md:col-span-2">{pwError}</p>}
              <div className="md:col-span-2">
                <button type="submit" disabled={pwBusy || !pw.current || !pw.next} className={btnSolid}>
                  {pwBusy ? "Updating..." : "Update password"}
                </button>
              </div>
            </form>
          </Card>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-24">
          <Card>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-stone-900">Profile strength</span>
              <span className="text-sm font-bold text-orange-600">{completeness}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-orange-100">
              <div
                className="h-full rounded-full bg-orange-500 transition-all"
                style={{ width: `${completeness}%` }}
              />
            </div>
            {missing.length > 0 ? (
              <ul className="m-0 mt-3 list-none p-0 text-xs text-stone-500">
                {missing.map((item) => (
                  <li key={item.label} className="py-0.5">
                    • {item.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 mt-3 text-xs text-emerald-600">Your profile is complete. Great work!</p>
            )}
          </Card>

          <nav className="hidden rounded-2xl border border-orange-100 bg-white p-2 shadow-sm xl:block" aria-label="Sections">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="block rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 no-underline hover:bg-orange-50 hover:text-orange-700"
              >
                {section.label}
              </a>
            ))}
          </nav>
        </aside>
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-orange-200 bg-white/95 backdrop-blur lg:left-[250px]">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-3">
            <span className="text-sm text-stone-600">You have unsaved changes</span>
            <div className="flex gap-2">
              <button type="button" onClick={onDiscard} disabled={saving} className={btnOutline}>
                Discard
              </button>
              <button type="submit" form="company-form" disabled={saving} className={btnSolid}>
                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </CompanyLayout>
  );
};

export default CompanyProfile;