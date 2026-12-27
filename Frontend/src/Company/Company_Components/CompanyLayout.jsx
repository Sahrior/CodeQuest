import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { LogoAvatar } from "./companyShared";

const NAV_ITEMS = [
  {
    label: "Dashboard",
    to: "/company",
    end: true,
    icon: "M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z",
  },
  {
    label: "Profile",
    to: "/company/profile",
    icon: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  },
  {
    label: "Create Job",
    to: "/company/create-job",
    icon: "M4 4h16v16H4zM12 8v8M8 12h8",
  },
  {
    label: "Contests",
    to: "/company/contests",
    icon: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4",
  },
  {
    label: "Manage Jobs",
    to: "/company/jobs",
    icon: "M3 7h18v13H3zM8 7V4h8v3",
  },
];

const storedName = () => {
  try {
    return JSON.parse(localStorage.getItem("user"))?.name || "Your company";
  } catch {
    return "Your company";
  }
};

export default function CompanyLayout({ title, company, children }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const name = company?.name || storedName();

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
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-orange-50/60 text-stone-900 [&_button]:font-[inherit] [&_input]:font-[inherit] [&_select]:font-[inherit] [&_textarea]:font-[inherit]">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col bg-[#1c1410] text-stone-300 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 px-5 py-6">
          <LogoAvatar name={name} src={company?.logo_url} size={40} />
          <div className="min-w-0">
            <div className="truncate text-base font-bold text-white">{name}</div>
            <div className="text-[11px] uppercase tracking-wider text-stone-500">Recruiter portal</div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Company">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium no-underline transition-colors ${
                  isActive
                    ? "bg-orange-600 text-white"
                    : "text-stone-400 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              <svg
                className="h-5 w-5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={item.icon} />
              </svg>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="px-5 py-5 text-[11px] text-stone-600">CodeQuest for companies</div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-orange-100 bg-white/90 px-5 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border border-orange-200 bg-white lg:hidden"
            >
              <span className="h-0.5 w-[18px] rounded bg-stone-800" />
              <span className="h-0.5 w-[18px] rounded bg-stone-800" />
              <span className="h-0.5 w-[18px] rounded bg-stone-800" />
            </button>
            <h1 className="m-0 text-xl font-bold text-stone-900">{title}</h1>
          </div>

          <div className="flex items-center gap-3">
            {company && (
              <span
                className={`hidden rounded-full px-3 py-1 text-xs font-semibold sm:inline-block ${
                  company.is_verified ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                }`}
              >
                {company.is_verified ? "Verified" : "Pending verification"}
              </span>
            )}

            <div className="hidden text-right sm:block">
              <div className="max-w-[160px] truncate text-sm font-semibold text-stone-900">{name}</div>
              <div className="text-xs text-stone-500">Recruiter</div>
            </div>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Open account menu"
                className="cursor-pointer rounded-xl border-0 bg-transparent p-0 ring-1 ring-orange-200 hover:ring-2 hover:ring-orange-400"
              >
                <LogoAvatar name={name} src={company?.logo_url} size={40} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+10px)] w-52 rounded-xl border border-orange-100 bg-white p-1.5 shadow-xl shadow-stone-900/10"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/company/profile");
                    }}
                    className="block w-full cursor-pointer rounded-lg border-0 bg-transparent px-3 py-2 text-left text-sm text-stone-900 hover:bg-orange-50"
                  >
                    Company profile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={logout}
                    className="block w-full cursor-pointer rounded-lg border-0 bg-transparent px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1200px] px-5 pb-16 pt-6">{children}</main>
      </div>
    </div>
  );
}