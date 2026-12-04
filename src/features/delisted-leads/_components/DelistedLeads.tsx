import { useCallback, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  Button,
  CompanySymbolBadge,
  EmailLink,
  ErrorState,
  Modal,
  Table,
  TypeBadge,
} from "@/components/ui";
import { Column } from "@/components/ui/Table";
import { LongTextCell } from "@/components/ui/LongTextCell";
import { showErrorToast, showSuccessToast } from "@/lib/toast";
import { formatEasternDateTime } from "@/lib/est";
import { getLeadGridLabel } from "@/features/backoffice-shared/constants";
import { useGridPage } from "@/lib/use-grid-page";
import { DelistedLeadDrawer } from "./DelistedLeadDrawer";
import { DelistLeadModal, type DelistModalState } from "./DelistLeadModal";
import {
  getDelistedBrandLabel,
  useDelistedLeads,
  useRestoreDelistedLead,
  type DelistedLeadRow,
} from "../_lib/data";
import {
  buildCompanyLeadGroups,
  summarizeBrands,
  type CompanyLeadGroup,
} from "../_lib/group";

const DEFAULT_ROWS_PER_PAGE = 500;

/**
 * Two kinds of rows in one table: one company group row per company, and —
 * while that company is expanded — one child row per lead.
 */
type DisplayRow =
  | { kind: "company"; group: CompanyLeadGroup }
  | { kind: "lead"; lead: DelistedLeadRow };

function formatDate(value: string | null): string {
  if (!value) return "";
  return Number.isNaN(new Date(value).getTime()) ? value : formatEasternDateTime(value);
}

function companyLabel(group: CompanyLeadGroup): string {
  return group.companyName || group.companySymbol || "Unknown company";
}

function textCell(value: string | null): React.ReactNode {
  if (!value) return null;
  return <span className="block max-w-full truncate">{value}</span>;
}

export function DelistedLeads() {
  const {
    page,
    perPage,
    setPage,
    setPerPage,
    url,
    searchInput,
    setSearchInput,
  } = useGridPage({ initialPerPage: DEFAULT_ROWS_PER_PAGE });

  // Grouping happens in the client over the loaded page, so the API is never
  // asked to group. A groupBy left in the URL must not turn the flat page into
  // a grouped response the table would then nest a second hierarchy into.
  const grid = useMemo(
    () => ({
      search: url.grid.search,
      filters: url.grid.filters,
      sort: url.grid.sort,
    }),
    [url.grid.search, url.grid.filters, url.grid.sort],
  );

  const { data: result, isLoading, isError, error, refetch } = useDelistedLeads(
    page,
    perPage,
    grid,
  );
  const data = result?.data ?? [];
  const serverPagination = result?.meta
    ? {
        meta: result.meta,
        onPageChange: setPage,
        onPerPageChange: setPerPage,
      }
    : undefined;

  const restoreMutation = useRestoreDelistedLead();
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<DelistModalState | null>(null);
  const [restoreRow, setRestoreRow] = useState<DelistedLeadRow | null>(null);
  // Collapsed by default: one readable row per company, not one per lead.
  const [expandedCompanies, setExpandedCompanies] = useState<
    Record<string, boolean>
  >({});

  const toggleCompany = useCallback((key: string) => {
    setExpandedCompanies((current) => ({ ...current, [key]: !current[key] }));
  }, []);

  const companyGroups = useMemo(() => buildCompanyLeadGroups(data), [data]);

  const displayRows = useMemo<DisplayRow[]>(() => {
    const rows: DisplayRow[] = [];
    for (const group of companyGroups) {
      rows.push({ kind: "company", group });
      if (expandedCompanies[group.key]) {
        for (const lead of group.leads) {
          rows.push({ kind: "lead", lead });
        }
      }
    }
    return rows;
  }, [companyGroups, expandedCompanies]);

  const selectedRow = useMemo(
    () => data.find((row) => row.leadId === selectedLeadId) ?? null,
    [data, selectedLeadId],
  );

  const confirmRestore = async () => {
    if (!restoreRow || restoreMutation.isPending) return;
    try {
      const restored = await restoreMutation.mutateAsync(restoreRow.leadId);
      showSuccessToast(
        `Company restored: ${restored.leadsRestored} lead${
          restored.leadsRestored === 1 ? "" : "s"
        } returned to the calling stream.`,
      );
      setRestoreRow(null);
      setSelectedLeadId(null);
    } catch (mutationError) {
      showErrorToast(mutationError);
    }
  };

  const columns = useMemo<Column<DisplayRow>[]>(
    () => [
      {
        // Company row: symbol + name + lead count + the expand/collapse
        // chevron. Lead row: the lead's grid id, indented under its company.
        title: "Company / Lead",
        key: "companySymbol",
        width: 280,
        minWidth: 220,
        groupable: false,
        getValue: (row) =>
          row.kind === "company"
            ? [row.group.companySymbol, row.group.companyName]
                .filter(Boolean)
                .join(" ") || "Unknown company"
            : getLeadGridLabel(row.lead),
        render: (row) => {
          if (row.kind === "lead") {
            return (
              <span className="flex min-w-0 items-center gap-2 pl-6 text-slate-600 dark:text-slate-300">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600"
                />
                <span className="truncate">{getLeadGridLabel(row.lead)}</span>
              </span>
            );
          }

          const { group } = row;
          const isExpanded = Boolean(expandedCompanies[group.key]);
          return (
            <button
              type="button"
              aria-expanded={isExpanded}
              title={
                isExpanded
                  ? `Collapse ${companyLabel(group)}`
                  : `Expand ${companyLabel(group)}`
              }
              onClick={(event) => {
                event.stopPropagation();
                toggleCompany(group.key);
              }}
              className="flex min-w-0 cursor-pointer items-center gap-2 text-left"
            >
              {isExpanded ? (
                <ChevronDown
                  size={16}
                  className="shrink-0 text-slate-400 dark:text-slate-500"
                />
              ) : (
                <ChevronRight
                  size={16}
                  className="shrink-0 text-slate-400 dark:text-slate-500"
                />
              )}
              {group.companySymbol ? (
                <CompanySymbolBadge symbol={group.companySymbol} index={0} />
              ) : null}
              {group.companyName ? (
                <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                  {group.companyName}
                </span>
              ) : !group.companySymbol ? (
                <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                  Unknown company
                </span>
              ) : null}
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {group.leadCount}
              </span>
            </button>
          );
        },
      },
      {
        title: "Full Name",
        key: "fullName",
        groupable: false,
        getValue: (row) => (row.kind === "lead" ? row.lead.fullName ?? "" : ""),
        render: (row) => (row.kind === "lead" ? textCell(row.lead.fullName) : null),
      },
      {
        title: "Contact Type",
        key: "contactType",
        groupable: false,
        getValue: (row) => (row.kind === "lead" ? row.lead.contactType ?? "" : ""),
        render: (row) =>
          row.kind === "lead" && row.lead.contactType ? (
            <TypeBadge value={row.lead.contactType} kind="contact" />
          ) : null,
      },
      {
        title: "Email",
        key: "email",
        groupable: false,
        getValue: (row) => (row.kind === "lead" ? row.lead.email ?? "" : ""),
        render: (row) =>
          row.kind === "lead" && row.lead.email ? (
            <EmailLink value={row.lead.email} />
          ) : null,
      },
      {
        // Company-wide, so shown once on the company row and left blank on
        // each child lead instead of repeating the same value per lead.
        title: "Delisted At",
        key: "delistedAt",
        type: "date",
        groupable: false,
        getValue: (row) =>
          row.kind === "company" ? formatDate(row.group.delistedAt) : "",
        render: (row) =>
          row.kind === "company" ? textCell(formatDate(row.group.delistedAt)) : null,
      },
      {
        title: "Delisted By",
        key: "delistedByName",
        groupable: false,
        getValue: (row) =>
          row.kind === "company" ? row.group.delistedByName ?? "" : "",
        render: (row) =>
          row.kind === "company" ? textCell(row.group.delistedByName) : null,
      },
      {
        title: "Reason",
        key: "delistedReason",
        longText: true,
        groupable: false,
        getValue: (row) =>
          row.kind === "company" ? row.group.delistedReason ?? "" : "",
        render: (row) =>
          row.kind === "company" && row.group.delistedReason ? (
            <LongTextCell
              value={row.group.delistedReason}
              label="Delisting reason"
              preview={90}
            />
          ) : null,
      },
      {
        // Compact summary only: "95RM, Benton, SVG +4". The full list is in
        // the cell tooltip (column getValue), so the column never stretches.
        title: "Delisted Brands",
        key: "delistedBrands",
        width: 220,
        minWidth: 140,
        maxWidth: 260,
        filterable: false,
        sortable: false,
        groupable: false,
        getValue: (row) =>
          row.kind === "company"
            ? row.group.delistedBrands.map(getDelistedBrandLabel).join(", ")
            : "",
        render: (row) => {
          if (row.kind !== "company" || row.group.delistedBrands.length === 0) {
            return null;
          }
          const summary = summarizeBrands(
            row.group.delistedBrands.map(getDelistedBrandLabel),
          );
          return (
            <span className="inline-flex max-w-full items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              <span className="truncate">{summary.text}</span>
              {summary.hidden > 0 && (
                <span className="shrink-0 text-rose-500 dark:text-rose-400">
                  +{summary.hidden}
                </span>
              )}
            </span>
          );
        },
      },
      {
        // Company-level actions only; the same buttons used to repeat on
        // every lead at the company. Stops propagation so the row's click
        // (expand/collapse) does not fire too.
        title: "Actions",
        key: "actions",
        width: 96,
        minWidth: 96,
        maxWidth: 96,
        resizable: false,
        filterable: false,
        sortable: false,
        groupable: false,
        render: (row) => {
          if (row.kind !== "company") return null;
          // The API takes any lead at the company; edit/restore is
          // company-wide either way.
          const representative = row.group.leads[0];
          if (!representative) return null;
          return (
            <div
              className="flex items-center gap-1.5"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                aria-label={`Edit delisting reason for ${companyLabel(row.group)}`}
                title="Edit reason"
                onClick={() => setModalState({ mode: "edit", row: representative })}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                aria-label={`Restore company of ${companyLabel(row.group)}`}
                title="Restore company"
                onClick={() => setRestoreRow(representative)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-emerald-200 text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          );
        },
      },
    ],
    [expandedCompanies, toggleCompany],
  );

  if (isError) {
    return (
      <ErrorState
        error={error}
        title="Failed to load delisted leads"
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="min-h-full">
      <Table
        data={displayRows}
        columns={columns}
        isLoading={isLoading}
        serverPagination={serverPagination}
        serverSearch={{
          value: searchInput,
          onChange: setSearchInput,
          placeholder: "Search lead, symbol, company, name, email, or reason",
        }}
        serverGrid={{
          filters: url.filterItems,
          rootGate: url.rootGate,
          sort: url.sortRules,
          groupBy: null,
          onFiltersChange: url.setFilters,
          onSortChange: url.setSort,
          // Grouping is fixed (one group per company) and built client-side,
          // so the generic Group panel has nothing to offer here.
          onGroupByChange: () => {},
        }}
        showGroupPanel={false}
        headerContent={
          <Button
            onClick={() => setModalState({ mode: "create" })}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 cursor-pointer"
          >
            <Plus size={16} />
            Delist a Lead
          </Button>
        }
        title="Delisted Leads"
        description="Leads whose company is delisted. Companies are grouped from the current page — a company split across pages appears on each. Expand a company for its leads; edit the reason or restore from the company row."
        emptyText="No delisted leads found."
        onRowClick={(row) => {
          if (row.kind === "lead") {
            setSelectedLeadId(row.lead.leadId);
            return;
          }
          toggleCompany(row.group.key);
        }}
      />

      <DelistedLeadDrawer
        row={selectedRow}
        onClose={() => setSelectedLeadId(null)}
        onEditReason={(row) => {
          setSelectedLeadId(null);
          setModalState({ mode: "edit", row });
        }}
        onRestore={(row) => {
          // Close the drawer before raising the restore confirm, so only one
          // overlay and one backdrop are on screen at a time.
          setSelectedLeadId(null);
          setRestoreRow(row);
        }}
        isRestoring={restoreMutation.isPending}
      />

      {/* Mounted only while open, so the lead picker does not load on page visit. */}
      {modalState && (
        <DelistLeadModal state={modalState} onClose={() => setModalState(null)} />
      )}

      {/* Modal, not Confirmation: the drawer above is portaled at z-200, and a
          z-50 confirm rendered under its backdrop (visible, greyed, unclickable). */}
      <Modal
        isOpen={restoreRow !== null}
        onClose={() => setRestoreRow(null)}
        title="Restore this company?"
        description={`Every lead at ${
          restoreRow?.companyName || restoreRow?.companySymbol || "this company"
        } goes back to the lead type it had before it was delisted, and returns to the calling stream.`}
        secondaryAction={{
          label: "Cancel",
          variant: "secondary",
          onClick: () => setRestoreRow(null),
        }}
        primaryAction={{
          label: restoreMutation.isPending ? "Restoring..." : "Restore Company",
          onClick: () => void confirmRestore(),
        }}
      />
    </div>
  );
}
