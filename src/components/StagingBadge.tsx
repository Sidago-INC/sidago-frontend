// Visible on every page when built or served with `--mode staging`, so nobody
// mistakes the staging app for production. Never renders in production.
export const IS_STAGING = import.meta.env.VITE_APP_ENV === "staging";

export function StagingBadge() {
  if (!IS_STAGING) return null;
  return (
    <div
      role="status"
      aria-label="Staging environment"
      style={{
        position: "fixed",
        right: 12,
        bottom: 12,
        zIndex: 2147483647,
        pointerEvents: "none",
        background: "#C2410C",
        color: "#fff",
        font: "700 11px/1 system-ui, sans-serif",
        letterSpacing: "0.12em",
        padding: "7px 10px",
        borderRadius: 6,
        boxShadow: "0 2px 8px rgba(0,0,0,.25)",
      }}
    >
      STAGING
    </div>
  );
}
