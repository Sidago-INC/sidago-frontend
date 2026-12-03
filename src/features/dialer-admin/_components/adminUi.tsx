import type { ReactNode } from "react";

// The dialer admin page's shared pieces: one look for every section on it.

export function errMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message: string | string[] }).message;
    return Array.isArray(m) ? m.join(", ") : m;
  }
  return "Something went wrong.";
}

export const input =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
export const btn =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
export const primary = `${btn} bg-blue-600 text-white hover:bg-blue-500`;
export const ghost = `${btn} border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800`;
export const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
export const td = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

export function Section({ title, hint, children, actions }: { title: string; hint?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section
      data-testid={`section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <div className="flex-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-gray-100">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-slate-500 dark:text-gray-400">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Pill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        ok
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
          : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
      }`}
    >
      {children}
    </span>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-gray-800">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{label}</div>
      <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-gray-100">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{sub}</div>}
    </div>
  );
}
