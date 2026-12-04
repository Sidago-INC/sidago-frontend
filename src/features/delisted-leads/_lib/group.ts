import type { DelistedLeadRow } from "./data";

/**
 * One company's worth of delisted leads, collapsed from the flat API page.
 *
 * Delisting is company-wide, so every lead at a company repeats the same
 * Delisted At / Delisted By / Reason / Brands. Carrying those once per company
 * is what keeps the table from repeating the same long values on every row.
 */
export type CompanyLeadGroup = {
  /** Stable identity for expand/collapse state. */
  key: string;
  companySymbol: string | null;
  companyName: string | null;
  leadCount: number;
  leads: DelistedLeadRow[];
  delistedAt: string | null;
  delistedByName: string | null;
  delistedReason: string | null;
  delistedBrands: string[];
};

function companyKey(row: DelistedLeadRow): string {
  const symbol = row.companySymbol?.trim();
  if (symbol) return `symbol:${symbol.toLowerCase()}`;

  const name = row.companyName?.trim();
  if (name) return `name:${name.toLowerCase()}`;

  // No company identity at all — keep the lead on its own row rather than
  // merging unrelated companies under one fake group.
  return `lead:${row.leadId}`;
}

/**
 * Groups the loaded page by company symbol, falling back to company name.
 * Purely client-side: a company split across two pages appears on each page
 * with only that page's leads.
 */
export function buildCompanyLeadGroups(
  rows: DelistedLeadRow[],
): CompanyLeadGroup[] {
  const groups = new Map<string, CompanyLeadGroup>();

  for (const row of rows) {
    const key = companyKey(row);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        companySymbol: null,
        companyName: null,
        leadCount: 0,
        leads: [],
        delistedAt: null,
        delistedByName: null,
        delistedReason: null,
        delistedBrands: [],
      };
      groups.set(key, group);
    }

    group.leads.push(row);
    group.leadCount += 1;

    if (!group.companySymbol && row.companySymbol?.trim()) {
      group.companySymbol = row.companySymbol.trim();
    }
    if (!group.companyName && row.companyName?.trim()) {
      group.companyName = row.companyName.trim();
    }
    // The delist fields are company-wide, so every lead repeats them — take
    // the first non-empty value rather than re-deriving per row.
    if (!group.delistedAt && row.delistedAt) group.delistedAt = row.delistedAt;
    if (!group.delistedByName && row.delistedByName) {
      group.delistedByName = row.delistedByName;
    }
    if (!group.delistedReason && row.delistedReason) {
      group.delistedReason = row.delistedReason;
    }
    for (const brand of row.delistedBrands) {
      if (!group.delistedBrands.includes(brand)) {
        group.delistedBrands.push(brand);
      }
    }
  }

  return [...groups.values()];
}

/**
 * Short brand summary for the company row: "SVG", "95RM, Benton, SVG", or
 * "95RM, Benton, SVG" plus a "+4" overflow count. The full list lives in the
 * cell tooltip.
 */
export function summarizeBrands(
  labels: string[],
  max = 3,
): { text: string; hidden: number } {
  if (labels.length === 0) return { text: "", hidden: 0 };
  if (labels.length <= max) return { text: labels.join(", "), hidden: 0 };
  return {
    text: labels.slice(0, max).join(", "),
    hidden: labels.length - max,
  };
}
