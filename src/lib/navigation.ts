import {
  Ban,
  BarChart2,
  Building2,
  Clock,
  Flame,
  History,
  LayoutDashboard,
  List,
  Lock,
  Mail,
  MailWarning,
  MailX,
  MessageSquare,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Headset,
  Target,
  Upload,
  UserPlus,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  buildAgentPageNavItems,
  flattenUniqueAgents,
  type BrandWithAgents,
} from "./navigation-agents";

export const BRAND_MANAGEMENT_PATH = "/brand-management";

export type UserRole = "agent" | "admin" | "backoffice";

export type NavigationItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  children?: NavigationItem[];
  /**
   * Open in a new browser tab instead of navigating in place.
   *
   * Used by Add New: the team works from a source list in another window and
   * copies each contact across, so navigating away from that list and back for
   * every lead is the slow part. The old CRM opened its Create Contact form in
   * its own window for exactly this reason.
   */
  openInNewTab?: boolean;
};

export type NavigationOptions = {
  // Brands added after svg, 95rm and benton.
  extraBrands?: { code: string; displayName: string }[];
  isSuperOwner?: boolean;
  /** The signed-in agent has a predictive-dialer account (pilot). */
  agentHasDialer?: boolean;
};

export type NavigationUserContext = {
  id?: string;
  name?: string;
  role: UserRole;
};

const AGENT_CHILDREN: NavigationItem[] = [
  {
    label: "Calls",
    href: "/calls",
    icon: Phone,
  },
  {
    label: "Call Logs",
    href: "/call-logs",
    icon: History,
  },
  {
    label: "Lead Manual Update",
    href: "/lead-manual-update",
    icon: RefreshCw,
  },
];

/** The slug the per-agent pages use for this user (same rule as the menu links). */
export function agentSlugOf(user: { id?: string; name?: string }) {
  return slugifyAgentName(user.name || user.id || "agent");
}

function slugifyAgentName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "-");
}

function cloneNavigationItems(items: NavigationItem[]): NavigationItem[] {
  return items.map((item) => ({
    ...item,
    children: item.children ? cloneNavigationItems(item.children) : undefined,
  }));
}

function withAgentParams(href: string, agent: { id?: string; name?: string }) {
  const agentSlug = slugifyAgentName(agent.name || agent.id || "agent");
  const agentId = agent.id || agentSlug;
  return `${href}?agent=${agentSlug}&agentId=${agentId}`;
}

function buildAgentNavigation(
  user?: NavigationUserContext,
  options?: NavigationOptions,
): NavigationItem[] {
  if (!user) {
    return agentNavigation;
  }

  return [
    {
      label: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      label: "Monthly Stats",
      href: "/monthly-stats-points",
      icon: BarChart2,
    },
    {
      label: "Calls",
      href: withAgentParams("/calls", user),
      icon: Phone,
    },
    ...(options?.agentHasDialer
      ? [
          {
            label: "Predictive Dialer",
            href: withAgentParams("/dialer-calls", user),
            icon: Headset,
          },
        ]
      : []),
    {
      label: "Call Logs",
      href: withAgentParams("/call-logs", user),
      icon: History,
    },
    {
      label: "Lead Manual Update",
      href: withAgentParams("/lead-manual-update", user),
      icon: RefreshCw,
    },
  ];
}

export const agentNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Monthly Stats",
    href: "/monthly-stats-points",
    icon: BarChart2,
  },
  ...cloneNavigationItems(AGENT_CHILDREN),
];

function buildAgentsNavSection(brands: BrandWithAgents[]): NavigationItem {
  return {
    label: "Agents",
    icon: Users,
    children: brands
      .filter((brand) => brand.agents.length > 0)
      .map((brand) => ({
        label: brand.brandName,
        icon: Building2,
        children: brand.agents.map((agent) => ({
          label: agent.name,
          icon: UserPlus,
          children: buildAgentPageNavItems(agent),
        })),
      })),
  };
}

function buildSmsNavSection(agents: BrandWithAgents["agents"]): NavigationItem {
  return {
    label: "SMS",
    icon: MessageSquare,
    children: agents.map((agent) => ({
      label: agent.name,
      href: `/sms?agent=${encodeURIComponent(agent.slug)}&agentId=${encodeURIComponent(agent.agentId)}`,
      icon: MessageSquare,
    })),
  };
}

function buildEmailNavSection(agents: BrandWithAgents["agents"]): NavigationItem {
  return {
    label: "Email",
    icon: Mail,
    children: [
      ...agents.map((agent) => ({
        label: agent.name,
        href: `/email?agent=${encodeURIComponent(agent.slug)}&agentId=${encodeURIComponent(agent.agentId)}`,
        icon: Mail,
      })),
      {
        label: "Blocked",
        href: "/blocked-email",
        icon: MailX,
      },
      {
        label: "Blocklist Directory",
        href: "/email-blocklist-directory",
        icon: List,
      },
      {
        label: "Dead/Missing",
        href: "/dead-missing-email",
        icon: MailWarning,
      },
    ],
  };
}

function extraBrandItems(
  brands: NavigationOptions["extraBrands"],
  basePath: string,
  icon: LucideIcon,
): NavigationItem[] {
  return (brands ?? []).map((brand) => ({
    label: brand.displayName,
    href: `${basePath}/${brand.code}`,
    icon,
  }));
}

function buildAdminNavigation(
  brandsWithAgents?: BrandWithAgents[],
  options?: NavigationOptions,
): NavigationItem[] {
  const uniqueAgents = brandsWithAgents
    ? flattenUniqueAgents(brandsWithAgents)
    : [];

  return [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  ...(brandsWithAgents ? [buildAgentsNavSection(brandsWithAgents)] : []),
  ...(options?.isSuperOwner
    ? [{ label: "Brand Management", href: BRAND_MANAGEMENT_PATH, icon: Building2 }]
    : []),
  {
    label: "Level 2",
    icon: Package,
    children: [
      {
        label: "Update",
        href: "/level-2-update",
        icon: RefreshCw,
      },
      {
        label: "History",
        href: "/level-2-history",
        icon: History,
      },
      {
        label: "Delisted Leads",
        href: "/delisted-leads",
        icon: Ban,
      },
    ],
  },
  {
    label: "Fix Leads",
    href: "/fix-leads",
    icon: Wrench,
  },
  {
    label: "Leads Stats",
    href: "/leads-stats",
    icon: BarChart2,
  },
  buildSmsNavSection(uniqueAgents),
  buildEmailNavSection(uniqueAgents),
  {
    label: "Company",
    icon: Building2,
    children: [
      {
        label: "Add New",
        href: "/companies/add",
        icon: UserPlus,
      },
      {
        label: "Update",
        href: "/companies/update",
        icon: Building2,
      },
    ],
  },
  {
    label: "Leads",
    icon: Target,
    children: [
      {
        label: "All",
        href: "/leads",
        icon: Target,
      },
      {
        label: "Add New",
        href: "/leads/add",
        icon: UserPlus,
        openInNewTab: true,
      },
      {
        label: "Bulk Import",
        href: "/leads/bulk-import",
        icon: Upload,
      },
    ],
  },
  {
    label: "Additional Contacts",
    href: "/additional-contacts",
    icon: UserPlus,
  },
  {
    label: "Reports",
    icon: BarChart2,
    children: [
      {
        label: "Currently Hot",
        icon: Flame,
        children: [
          {
            label: "SVG",
            href: "/currently-hot-leads-svg",
            icon: Flame,
          },
          {
            label: "95RM",
            href: "/currently-hot-leads-95rm",
            icon: Flame,
          },
          {
            label: "Benton",
            href: "/currently-hot-leads-benton",
            icon: Flame,
          },
          ...extraBrandItems(options?.extraBrands, "/currently-hot-leads", Flame),
        ],
      },
      {
        label: "Recent Interest",
        icon: Clock,
        children: [
          {
            label: "SVG",
            href: "/recent-interest-svg",
            icon: Clock,
          },
          {
            label: "95RM",
            href: "/recent-interest-95rm",
            icon: Clock,
          },
          {
            label: "Benton",
            href: "/recent-interest-benton",
            icon: Clock,
          },
          ...extraBrandItems(options?.extraBrands, "/recent-interest", Clock),
        ],
      },
      {
        label: "Ever Been Hot",
        icon: RotateCcw,
        children: [
          {
            label: "SVG",
            href: "/ever-been-hot-svg",
            icon: RotateCcw,
          },
          {
            label: "95RM",
            href: "/ever-been-hot-95rm",
            icon: RotateCcw,
          },
          {
            label: "Benton",
            href: "/ever-been-hot-benton",
            icon: RotateCcw,
          },
          ...extraBrandItems(options?.extraBrands, "/ever-been-hot", RotateCcw),
        ],
      },
      {
        label: "Unassigned Hot",
        icon: Flame,
        children: [
          {
            label: "SVG",
            href: "/unassigned-hot-leads-svg",
            icon: Flame,
          },
          {
            label: "95RM",
            href: "/unassigned-hot-leads-95rm",
            icon: Flame,
          },
          {
            label: "Benton",
            href: "/unassigned-hot-leads-benton",
            icon: Flame,
          },
          ...extraBrandItems(options?.extraBrands, "/unassigned-hot-leads", Flame),
        ],
      },
      {
        label: "Closed Contact",
        href: "/closed-contacts",
        icon: Lock,
      },
    ],
  },
  {
    label: "Call Fraud",
    href: "/call-fraud",
    icon: ShieldAlert,
  },
  {
    label: "Dialer",
    href: "/dialer-admin",
    icon: Headset,
  },
];
}

export const adminOnlyNavigation: NavigationItem[] = buildAdminNavigation();

export function buildBackofficeNavigation(
  brandsWithAgents?: BrandWithAgents[],
  options?: NavigationOptions,
): NavigationItem[] {
  return cloneNavigationItems(
    buildAdminNavigation(brandsWithAgents, {
      extraBrands: options?.extraBrands,
    }).filter((item) => item.label !== "Agents"),
  );
}

export const backofficeNavigation: NavigationItem[] = buildBackofficeNavigation();

const navigationByRole: Record<UserRole, NavigationItem[]> = {
  agent: agentNavigation,
  admin: adminOnlyNavigation,
  backoffice: backofficeNavigation,
};

export function flattenNavigationHrefs(items: NavigationItem[]): string[] {
  return items.flatMap((item) => [
    ...(item.href ? [item.href.split("?")[0]] : []),
    ...(item.children ? flattenNavigationHrefs(item.children) : []),
  ]);
}

function normalizeQueryString(value: string) {
  const params = new URLSearchParams(value);
  const entries = Array.from(params.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return new URLSearchParams(entries).toString();
}

export function navigationHrefMatches(
  href: string,
  pathname: string,
  search = "",
) {
  const [hrefPath, hrefQuery = ""] = href.split("?");

  if (hrefPath !== pathname) {
    return false;
  }

  if (!hrefQuery) {
    return true;
  }

  return normalizeQueryString(hrefQuery) === normalizeQueryString(search);
}

export function findNavigationTrail(
  items: NavigationItem[],
  pathname: string,
  search = "",
): NavigationItem[] {
  let bestTrail: NavigationItem[] = [];

  const considerTrail = (trail: NavigationItem[]) => {
    const last = trail[trail.length - 1];
    if (!last?.href) {
      return;
    }

    if (trail.length > bestTrail.length) {
      bestTrail = trail;
    }
  };

  const walk = (
    navItems: NavigationItem[],
    trail: NavigationItem[],
    matchMode: "exact" | "path",
  ) => {
    for (const item of navItems) {
      const nextTrail = [...trail, item];

      if (item.href) {
        const matches =
          matchMode === "exact"
            ? navigationHrefMatches(item.href, pathname, search)
            : !item.href.includes("?") &&
              item.href.split("?")[0] === pathname;

        if (matches) {
          considerTrail(nextTrail);
        }
      }

      if (item.children?.length) {
        walk(item.children, nextTrail, matchMode);
      }
    }
  };

  walk(items, [], "exact");
  if (bestTrail.length > 0) {
    return bestTrail;
  }

  walk(items, [], "path");
  return bestTrail;
}

const ROUTE_LABEL_FALLBACKS: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/calls": "Calls",
  "/dialer-calls": "Predictive Dialer",
  "/call-logs": "Call Logs",
  "/lead-manual-update": "Lead Manual Update",
  "/leads": "Leads",
  "/leads/add": "Add Lead",
  "/leads/bulk-import": "Bulk Import Leads",
  "/companies/update": "Update Company",
  "/companies/add": "Add Company",
  "/sms": "SMS",
  "/email": "Email",
  "/blocked-email": "Blocked Email",
  "/email-blocklist-directory": "Email Blocklist Directory",
  "/dead-missing-email": "Dead / Missing Email",
  "/level-2-update": "Level 2 Update",
  "/level-2-history": "Level 2 History",
  "/delisted-leads": "Delisted Leads",
  "/fix-leads": "Fix Leads",
  "/leads-stats": "Leads Stats",
  "/additional-contacts": "Additional Contacts",
  "/monthly-stats-points": "Monthly Stats",
  "/closed-contacts": "Closed Contacts",
  "/call-fraud": "Call Fraud Review",
  "/dialer-admin": "Predictive Dialer",
  "/currently-hot-leads-svg": "Currently Hot SVG",
  "/currently-hot-leads-95rm": "Currently Hot 95RM",
  "/currently-hot-leads-benton": "Currently Hot Benton",
  "/recent-interest-svg": "Recent Interest SVG",
  "/recent-interest-95rm": "Recent Interest 95RM",
  "/recent-interest-benton": "Recent Interest Benton",
  "/ever-been-hot-svg": "Ever Been Hot SVG",
  "/ever-been-hot-95rm": "Ever Been Hot 95RM",
  "/ever-been-hot-benton": "Ever Been Hot Benton",
  "/unassigned-hot-leads-svg": "Unassigned Hot SVG",
  "/unassigned-hot-leads-95rm": "Unassigned Hot 95RM",
  "/unassigned-hot-leads-benton": "Unassigned Hot Benton",
};

function formatPathFallback(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);
  const lastSegment = segments[segments.length - 1] ?? "Page";

  return lastSegment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getRouteLabelFallback(pathname: string) {
  if (ROUTE_LABEL_FALLBACKS[pathname]) {
    return ROUTE_LABEL_FALLBACKS[pathname];
  }

  if (pathname.startsWith("/fix-leads/") && pathname !== "/fix-leads") {
    return "Edit Fix Lead";
  }

  if (pathname.startsWith("/sms/")) {
    return formatPathFallback(pathname);
  }

  if (pathname.startsWith("/email/")) {
    return formatPathFallback(pathname);
  }

  return formatPathFallback(pathname);
}

export function getRouteBreadcrumbFallback(pathname: string) {
  if (pathname.startsWith("/fix-leads/") && pathname !== "/fix-leads") {
    return [
      { label: "Fix Leads", href: "/fix-leads" },
      { label: "Edit Fix Lead", href: pathname },
    ];
  }

  return [{ label: getRouteLabelFallback(pathname), href: pathname }];
};

export const getNavigationsForRole = (
  roleOrUser?: string | NavigationUserContext,
  brandsWithAgents?: BrandWithAgents[],
  options?: NavigationOptions,
): NavigationItem[] => {
  if (!roleOrUser) {
    return [];
  }

  if (typeof roleOrUser === "string") {
    if (roleOrUser === "admin") {
      return buildAdminNavigation(brandsWithAgents, options);
    }
    if (roleOrUser === "backoffice") {
      return buildBackofficeNavigation(brandsWithAgents, options);
    }
    return navigationByRole[roleOrUser as UserRole] ?? [];
  }

  if (roleOrUser.role === "agent") {
    return buildAgentNavigation(roleOrUser, options);
  }

  if (roleOrUser.role === "admin") {
    return buildAdminNavigation(brandsWithAgents, options);
  }

  if (roleOrUser.role === "backoffice") {
    return buildBackofficeNavigation(brandsWithAgents, options);
  }

  return navigationByRole[roleOrUser.role] ?? [];
};
