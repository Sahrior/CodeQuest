import { cardCls } from "./adminUtils";

// Shared body for admin pages that are planned but not built yet.
export default function ComingSoon({ heading, description, planned = [] }) {
  return (
    <div className={`${cardCls} mx-auto max-w-2xl p-10 text-center`}>
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-orange-100 text-orange-600">
        <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </div>
      <span className="inline-block rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-600">
        Coming soon
      </span>
      <h2 className="m-0 mt-3 text-xl font-bold text-slate-900">{heading}</h2>
      <p className="m-0 mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">{description}</p>

      {planned.length > 0 && (
        <ul className="m-0 mx-auto mt-6 max-w-sm list-none space-y-2 p-0 text-left">
          {planned.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm text-slate-600">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}