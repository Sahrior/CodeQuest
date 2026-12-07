import { API_URL } from "../../api";

export const assetUrl = (value) =>
  value && value.startsWith("/uploads/") ? `${API_URL}${value}` : value;

export const initialsOf = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

export const timeAgo = (value) => {
  const seconds = Math.floor((new Date() - new Date(value)) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export const linkSmall =
  "text-sm font-medium text-orange-600 no-underline hover:text-orange-700 hover:underline";

export const btnSolid =
  "inline-block cursor-pointer whitespace-nowrap rounded-lg border border-orange-500 bg-orange-500 px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";

export const btnOutline =
  "inline-block cursor-pointer whitespace-nowrap rounded-lg border border-orange-300 bg-white px-4 py-2 text-sm font-semibold text-orange-600 no-underline hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-60";

export const btnDanger =
  "inline-block cursor-pointer whitespace-nowrap rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60";

export function LogoAvatar({ name, src, size = 40 }) {
  const style = { width: size, height: size, fontSize: size * 0.38 };

  if (src) {
    return (
      <img
        className="shrink-0 rounded-xl border border-orange-100 bg-white object-cover"
        style={style}
        src={assetUrl(src)}
        alt={name}
      />
    );
  }

  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl bg-orange-500 font-bold text-white"
      style={style}
    >
      {initialsOf(name) || "?"}
    </div>
  );
}

export function Card({ id, title, subtitle, action, className = "", children }) {
  return (
    <section
      id={id}
      className={`min-w-0 scroll-mt-24 rounded-2xl border border-orange-100 bg-white p-5 shadow-sm ${className}`}
    >
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="m-0 text-base font-semibold text-stone-900">{title}</h2>
            {subtitle && <p className="m-0 mt-0.5 text-xs text-stone-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }) {
  return <p className="m-0 py-6 text-center text-sm text-stone-500">{children}</p>;
}