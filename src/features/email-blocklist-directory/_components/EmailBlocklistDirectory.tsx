
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Badge, EmailLink, ErrorState, Table, TypeBadge } from "@/components/ui";
import { Select } from "@/components/ui/Select";
import type { Column } from "@/components/ui/Table";
import { getLeadGridLabel } from "@/features/backoffice-shared/constants";
import {
  buildExtraBrandLeadTypeColumns,
  resolveBrandLabel,
} from "@/features/backoffice-shared/extra-brand-columns";
import { useExtraBrands } from "@/hooks/useBrandCatalog";
import { useSearchParams } from "react-router-dom";
import { Filter } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useGridPage } from "@/lib/use-grid-page";
import { LEAD_TYPE_OPTIONS } from "@/types/lead-type.types";
import {
  getBrandLabel,
  getEmailBlacklistDisplayLeadId,
  type EmailBlocklistDirectoryRow,
  useEmailBlacklistDirectory,
} from "../_lib/data";
import { BlocklistLeadTypeBadge } from "./BlocklistLeadTypeBadge";
import { EmailBlocklistDirectoryDrawer } from "./EmailBlocklistDirectoryDrawer";

const DEFAULT_ROWS_PER_PAGE = 500;

function HistoryCell({ count }: { count: number }) {
  return (
    <span
      className="block max-w-72 truncate text-sm text-slate-700 dark:text-slate-200"
      title={`${count} call history entr${count === 1 ? "y" : "ies"}`}
    >
      {count > 0 ? `${count} entr${count === 1 ? "y" : "ies"}` : "-"}
    </span>
  );
}

// Keeps rows short when a lead is blacklisted on many brands. Up to three
// brands are shown in full, so "+1" never replaces a single badge.
function BlacklistedBrandsCell({ labels }: { labels: string[] }) {
  const visible = labels.length > 3 ? labels.slice(0, 2) : labels;
  const hidden = labels.slice(visible.length);

  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((label, index) => (
        <Badge key={`${label}-${index}`}>{label}</Badge>
      ))}
      {hidden.length > 0 && (
        <span
          title={hidden.join(", ")}
          aria-label={`${hidden.length} more: ${hidden.join(", ")}`}
        >
          <Badge>+{hidden.length}</Badge>
        </span>
      )}
    </div>
  );
}

export function EmailBlocklistDirectory() {
  const [searchParams] = useSearchParams();
  const selectedLead = searchParams.get("lead");
  const {
    page,
    perPage,
    setPage,
    setPerPage,
    url,
    searchInput,
    setSearchInput,
  } = useGridPage({ initialPerPage: DEFAULT_ROWS_PER_PAGE });



  const { data: result, isLoading, isError, error, refetch } =
    useEmailBlacklistDirectory(page, perPage, url.grid);
  const data = result?.data ?? [];
  const serverPagination = result?.meta
    ? {
        meta: result.meta,
        onPageChange: setPage,
        onPerPageChange: setPerPage,
      }
    : undefined;
  const [filters, setFilters] = useState({
    svgLeadType: "",
    bentonLeadType: "",
    rm95LeadType: "",
  });

  const filteredRows = useMemo(
    () =>
      data.filter((row) => {
        if (filters.svgLeadType && row.leadTypeSvg !== filters.svgLeadType) {
          return false;
        }

        if (
          filters.bentonLeadType &&
          row.leadTypeBenton !== filters.bentonLeadType
        ) {
          return false;
        }

        if (filters.rm95LeadType && row.leadType95rm !== filters.rm95LeadType) {
          return false;
        }

        return true;
      }),
    [data, filters],
  );

  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const selectedRow = useMemo(
    () => filteredRows.find((row) => row.leadId === selectedLeadId) ?? null,
    [filteredRows, selectedLeadId],
  );

  useEffect(() => {
    if (!selectedLead) return;
    const row = filteredRows.find(
      (item) =>
        getEmailBlacklistDisplayLeadId(item).toLowerCase() ===
        selectedLead.toLowerCase(),
    );
    setSelectedLeadId(row?.leadId ?? null);
  }, [filteredRows, selectedLead]);

  const currentIndex = selectedRow
    ? filteredRows.findIndex((row) => row.leadId === selectedRow.leadId)
    : -1;
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const leadTypeSelectOptions = useMemo(
    () => [{ label: "All", value: "" }, ...LEAD_TYPE_OPTIONS],
    [],
  );

  const extraBrands = useExtraBrands();

  const columns = useMemo<Column<EmailBlocklistDirectoryRow>[]>(
    () => {
      const brandLabel = (brand: string) =>
        resolveBrandLabel(brand, extraBrands, getBrandLabel);

      return [
      {
        title: "Lead ID",
        key: "lead",
        getValue: (row) => getLeadGridLabel(row),
      },
      { title: "Company", key: "companyName" },
      { title: "Full Name", key: "fullName" },
      {
        title: "Email",
        key: "email",
        render: (row) =>
          row.email ? <EmailLink value={row.email} /> : <span>-</span>,
      },
      {
        title: "Contact Type",
        key: "contactType",
        render: (row) =>
          row.contactType ? (
            <TypeBadge value={row.contactType} kind="contact" />
          ) : (
            <span className="text-slate-400">-</span>
          ),
      },
      {
        // Key matches the backend/row field name (leadTypeSvg), not the
        // display-oriented "svgLeadType" the client-only filter dropdown uses.
        title: "Lead Type",
        key: "leadTypeSvg",
        render: (row) =>
          row.leadTypeSvg ? (
            <BlocklistLeadTypeBadge
              value={row.leadTypeSvg}
              brand="svg"
              blacklistedBrands={row.blacklistedBrands}
            />
          ) : (
            <span className="text-slate-400">-</span>
          ),
      },
      {
        title: "Lead Type Benton",
        key: "leadTypeBenton",
        render: (row) =>
          row.leadTypeBenton ? (
            <BlocklistLeadTypeBadge
              value={row.leadTypeBenton}
              brand="benton"
              blacklistedBrands={row.blacklistedBrands}
            />
          ) : (
            <span className="text-slate-400">-</span>
          ),
      },
      {
        title: "Lead Type 95RM",
        key: "leadType95rm",
        render: (row) =>
          row.leadType95rm ? (
            <BlocklistLeadTypeBadge
              value={row.leadType95rm}
              brand="95rm"
              blacklistedBrands={row.blacklistedBrands}
            />
          ) : (
            <span className="text-slate-400">-</span>
          ),
      },
      {
        // Not a backend grid field for this report — display only.
        title: "Blacklisted Brands",
        key: "blacklistedBrands",
        getValue: (row) => row.blacklistedBrands.map(brandLabel).join(", "),
        filterable: false,
        sortable: false,
        groupable: false,
        render: (row) => (
          <BlacklistedBrandsCell labels={row.blacklistedBrands.map(brandLabel)} />
        ),
      },
      {
        title: "SVG History",
        key: "svgHistory",
        getValue: (row) => String(row.callHistory.svg.length),
        filterable: false,
        sortable: false,
        groupable: false,
        render: (row) => <HistoryCell count={row.callHistory.svg.length} />,
      },
      {
        title: "Benton History",
        key: "bentonHistory",
        getValue: (row) => String(row.callHistory.benton.length),
        filterable: false,
        sortable: false,
        groupable: false,
        render: (row) => <HistoryCell count={row.callHistory.benton.length} />,
      },
      {
        title: "95RM History",
        key: "rm95History",
        getValue: (row) => String(row.callHistory["95rm"].length),
        filterable: false,
        sortable: false,
        groupable: false,
        render: (row) => <HistoryCell count={row.callHistory["95rm"].length} />,
      },
      ...extraBrands.flatMap((brand) =>
        buildExtraBrandLeadTypeColumns<EmailBlocklistDirectoryRow>([brand]).map(
          (column) => ({
            ...column,
            render: (row: EmailBlocklistDirectoryRow) => (
              <BlocklistLeadTypeBadge
                value={row.extraBrandStates?.[brand.code]?.leadType}
                brand={brand.code}
                blacklistedBrands={row.blacklistedBrands}
              />
            ),
          }),
        ),
      ),
      ...extraBrands.map(
        (brand): Column<EmailBlocklistDirectoryRow> => ({
          title: `${brand.displayName} History`,
          key: `extra-${brand.code}-history`,
          getValue: (row) => String(row.callHistory[brand.code]?.length ?? 0),
          filterable: false,
          sortable: false,
          groupable: false,
          render: (row) => (
            <HistoryCell count={row.callHistory[brand.code]?.length ?? 0} />
          ),
        }),
      ),
      ];
    },
    [extraBrands],
  );

  if (isError) {
    return (
      <ErrorState
        error={error}
        title="Failed to load email blocklist directory"
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="min-h-full">
      <Table
        isLoading={isLoading}
        data={filteredRows}
        columns={columns}
        serverPagination={serverPagination}
        serverSearch={{
          value: searchInput,
          onChange: setSearchInput,
          placeholder: "Search lead, symbol, name, or email",
        }}
        serverGrid={{
          filters: url.filterItems,
          rootGate: url.rootGate,
          sort: url.sortRules,
          groupBy: url.groupBy,
          onFiltersChange: url.setFilters,
          onSortChange: url.setSort,
          onGroupByChange: url.setGroupBy,
          groupCounts: result?.meta?.groups,
        }}
        title="Email Blocklist Directory"
        description="Review leads blacklisted by terminal lead type across all brands"
        emptyText={
          activeFilterCount > 0
            ? "No blocklisted emails match the current filters."
            : "No blocklisted emails found."
        }
        showTableWhenEmpty
        headerContent={
          <>
            {/* <div className="hidden items-center gap-3 xl:flex">
              <InlineFilterField label="Lead Type">
                <Select
                  value={filters.svgLeadType}
                  onChange={(value) =>
                    setFilters((current) => ({
                      ...current,
                      svgLeadType: String(value),
                    }))
                  }
                  options={leadTypeSelectOptions}
                  placeholder="All"
                  className="h-9 min-w-36 rounded px-3 py-2 text-sm"
                />
              </InlineFilterField>
              <InlineFilterField label="Lead Type Benton">
                <Select
                  value={filters.bentonLeadType}
                  onChange={(value) =>
                    setFilters((current) => ({
                      ...current,
                      bentonLeadType: String(value),
                    }))
                  }
                  options={leadTypeSelectOptions}
                  placeholder="All"
                  className="h-9 min-w-42 rounded px-3 py-2 text-sm"
                />
              </InlineFilterField>
              <InlineFilterField label="Lead Type 95RM">
                <Select
                  value={filters.rm95LeadType}
                  onChange={(value) =>
                    setFilters((current) => ({
                      ...current,
                      rm95LeadType: String(value),
                    }))
                  }
                  options={leadTypeSelectOptions}
                  placeholder="All"
                  className="h-9 min-w-36 rounded px-3 py-2 text-sm"
                />
              </InlineFilterField>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters({
                      svgLeadType: "",
                      bentonLeadType: "",
                      rm95LeadType: "",
                    })
                  }
                  className="inline-flex h-9 cursor-pointer items-center rounded px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                >
                  Clear
                </button>
              )}
            </div> */}

            <Popover className="relative">
              <PopoverButton className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                <Filter size={15} />
                {activeFilterCount > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                    {activeFilterCount}
                  </span>
                )}
              </PopoverButton>

              <PopoverPanel
                anchor="bottom end"
                className="z-20 mt-2 w-[min(92vw,22rem)] rounded-lg border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="space-y-3">
                  <Select
                    label="Lead Type"
                    value={filters.svgLeadType}
                    onChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        svgLeadType: String(value),
                      }))
                    }
                    options={leadTypeSelectOptions}
                    placeholder="All"
                    className="h-10 rounded px-3 py-2 text-sm"
                    labelClassName="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                  />
                  <Select
                    label="Lead Type Benton"
                    value={filters.bentonLeadType}
                    onChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        bentonLeadType: String(value),
                      }))
                    }
                    options={leadTypeSelectOptions}
                    placeholder="All"
                    className="h-10 rounded px-3 py-2 text-sm"
                    labelClassName="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                  />
                  <Select
                    label="Lead Type 95RM"
                    value={filters.rm95LeadType}
                    onChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        rm95LeadType: String(value),
                      }))
                    }
                    options={leadTypeSelectOptions}
                    placeholder="All"
                    className="h-10 rounded px-3 py-2 text-sm"
                    labelClassName="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                  />
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setFilters({
                          svgLeadType: "",
                          bentonLeadType: "",
                          rm95LeadType: "",
                        })
                      }
                      className="inline-flex h-9 cursor-pointer items-center rounded px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </PopoverPanel>
            </Popover>
          </>
        }
        onRowClick={(row) => {
          setSelectedLeadId(row.leadId);
        }}
      />

      <EmailBlocklistDirectoryDrawer
        row={selectedRow}
        currentIndex={currentIndex}
        rowCount={filteredRows.length}
        onCancel={() => setSelectedLeadId(null)}
        onNavigate={(index) => {
          const row = filteredRows[index];
          if (!row) return;
          setSelectedLeadId(row.leadId);
        }}
      />
    </div>
  );
}
