import {
  adminOnlyNavigation,
  agentNavigation,
  backofficeNavigation,
  BRAND_MANAGEMENT_PATH,
  flattenNavigationHrefs,
  type UserRole,
} from "./navigation";
import { ADMIN_AGENT_ROUTE_PATHS } from "./navigation-agents";

export const AUTH_NOTICE_KEY = "sidago_auth_notice";

// Report pages for brands added later, reached as /<report>/<brandCode>.
const EXTRA_BRAND_REPORT_ROUTES = [
  "/currently-hot-leads",
  "/recent-interest",
  "/ever-been-hot",
  "/unassigned-hot-leads",
];

const agentRoutes = new Set([
  ...flattenNavigationHrefs(agentNavigation),
  // The menu link is shown only to agents with a dialer account (AuthProvider).
  "/dialer-calls",
]);

const backofficeRoutes = new Set([
  ...flattenNavigationHrefs(backofficeNavigation),
  ...ADMIN_AGENT_ROUTE_PATHS,
  ...EXTRA_BRAND_REPORT_ROUTES,
]);

const adminRoutes = new Set([
  ...flattenNavigationHrefs(adminOnlyNavigation),
  ...ADMIN_AGENT_ROUTE_PATHS,
  ...EXTRA_BRAND_REPORT_ROUTES,
  BRAND_MANAGEMENT_PATH,
]);

const allProtectedRoutes = new Set([
  ...adminRoutes,
  ...agentRoutes,
  ...backofficeRoutes,
]);

export function getDashboardRouteForRole(role: UserRole): string {
  switch (role) {
    case "agent":
    case "backoffice":
    case "admin":
      return "/dashboard";
    default:
      return "/";
  }
}

function matchesRoute(routes: Set<string>, pathname: string): boolean {
  if (routes.has(pathname)) return true;
  // Allow dynamic sub-paths (e.g. /fix-leads/:leadId under /fix-leads). Match
  // by prefix + "/" so /fix-leadsx doesn't accidentally satisfy /fix-leads.
  for (const route of routes) {
    if (pathname.startsWith(route + "/")) return true;
  }
  return false;
}

export function hasRouteAccess(role: UserRole, pathname: string): boolean {
  if (role === "admin") {
    return matchesRoute(allProtectedRoutes, pathname);
  }

  if (role === "agent") {
    return matchesRoute(agentRoutes, pathname);
  }

  if (role === "backoffice") {
    return matchesRoute(backofficeRoutes, pathname);
  }

  return false;
}

export function setAuthNotice(message: string) {
  if (typeof window === "undefined") {
    return;
  }

  window.sessionStorage.setItem(AUTH_NOTICE_KEY, message);
}

export function consumeAuthNotice(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const message = window.sessionStorage.getItem(AUTH_NOTICE_KEY);

  if (message) {
    window.sessionStorage.removeItem(AUTH_NOTICE_KEY);
  }

  return message;
}
