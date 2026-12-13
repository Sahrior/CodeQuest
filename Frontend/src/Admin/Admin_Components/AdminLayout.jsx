import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { clearSession } from "./adminUtils";

const icon = (d) => (
  <svg
    className="h-[18px] w-[18px] shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const NAV_ITEMS = [
  { label: "Dashboard", to: "/admin", end: true, icon: icon("M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z") },
  { label: "Companies", to: "/admin/companies", icon: icon("M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1") },
  { label: "Community", to: "/admin/posts", icon: icon("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z") },
  { label: "Contests", to: "/admin/contests", icon: icon("M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3") },
  { label: "Interviews", to: "/admin/interviews", icon: icon("M23 7l-7 5 7 5zM1 5h15v14H1z") },
];

const storedName = () => {
  try {
    return JSON.parse(localStorage.getItem("user"))?.name || "Admin";
  } catch {
    return "Admin";
  }
};

export default function AdminLayout({ title, children }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const name = storedName();

  useEffect(() => {
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setSidebarOpen(false);
      }
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const logout = () => {
    clearSession();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 [&_button]:font-[inherit] [&_input]:font-[inherit] [&_select]:font-[inherit] [&_textarea]:font-[inherit]">
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[210px] flex-col border-r border-slate-100 bg-white transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-6 py-6 text-xl font-extrabold tracking-tight text-orange-600">CodeAdmin</div>

        <nav className="flex flex-1 flex-col gap-1 px-3">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 text-sm font-medium no-underline transition-colors ${
                  isActive
                    ? "border-orange-500 bg-orange-50 text-orange-600"
                    : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-100 px-6 py-4 text-[11px] text-slate-400">CodeQuest admin console</div>
      </aside>

      <div className="lg:pl-[210px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-100 bg-white px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
              className="cursor-pointer rounded-lg border-0 bg-transparent p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="m-0 text-lg font-bold text-orange-600">{title}</h1>
          </div>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Account menu"
              aria-expanded={menuOpen}
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border-0 bg-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-300"
            >
              {name[0]?.toUpperCase() || "A"}
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-12 w-52 rounded-xl border border-slate-100 bg-white p-1.5 shadow-lg">
                <div className="px-3 py-2">
                  <div className="truncate text-sm font-semibold text-slate-900">{name}</div>
                  <div className="text-xs text-slate-500">Administrator</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full cursor-pointer rounded-lg border-0 bg-transparent px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Log out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1200px] px-5 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}