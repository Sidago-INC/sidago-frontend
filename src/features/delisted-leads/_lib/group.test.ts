import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCompanyLeadGroups, summarizeBrands } from "./group.ts";

type Row = Parameters<typeof buildCompanyLeadGroups>[0][number];

function lead(overrides: Partial<Row>): Row {
  return {
    leadId: "lead-1",
    leadIdExternal: null,
    companySymbol: "ACME",
    companyName: "Acme Corp",
    fullName: "Ann Lee",
    email: null,
    phone: null,
    contactType: null,
    delistedAt: "2026-12-04T13:45:00Z",
    delistedByName: "Adil Waqas",
    delistedReason: "Delisted from the exchange",
    delistedBrands: ["svg"],
    ...overrides,
  };
}

test("leads at one company collapse into one group, in page order", () => {
  const groups = buildCompanyLeadGroups([
    lead({ leadId: "a" }),
    lead({ leadId: "b", fullName: "Bo Tran" }),
    lead({ leadId: "c", companySymbol: "ZED", companyName: "Zed Inc" }),
    lead({ leadId: "d", fullName: "Cy Roe" }),
  ]);

  assert.equal(groups.length, 2);
  assert.deepEqual(
    groups.map((g) => [g.companySymbol, g.leadCount]),
    [
      ["ACME", 3],
      ["ZED", 1],
    ],
  );
  assert.deepEqual(
    groups[0].leads.map((l) => l.leadId),
    ["a", "b", "d"],
  );
});

test("the symbol match ignores case and surrounding spaces", () => {
  const groups = buildCompanyLeadGroups([
    lead({ leadId: "a", companySymbol: "ACME" }),
    lead({ leadId: "b", companySymbol: " acme " }),
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].leadCount, 2);
});

test("a lead with no symbol groups by company name", () => {
  const groups = buildCompanyLeadGroups([
    lead({ leadId: "a", companySymbol: null, companyName: "Private Co" }),
    lead({ leadId: "b", companySymbol: "", companyName: "private co" }),
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].companyName, "Private Co");
});

test("leads with no company at all are never merged together", () => {
  const groups = buildCompanyLeadGroups([
    lead({ leadId: "a", companySymbol: null, companyName: null }),
    lead({ leadId: "b", companySymbol: null, companyName: null }),
  ]);

  assert.equal(groups.length, 2);
  assert.deepEqual(
    groups.map((g) => g.leadCount),
    [1, 1],
  );
});

test("company-wide fields come from the first lead that has them", () => {
  const groups = buildCompanyLeadGroups([
    lead({ leadId: "a", delistedReason: null, delistedByName: null }),
    lead({ leadId: "b", delistedReason: "Went private", delistedByName: "Sam" }),
  ]);

  assert.equal(groups[0].delistedReason, "Went private");
  assert.equal(groups[0].delistedByName, "Sam");
});

test("brands are the union across the company's leads, without repeats", () => {
  const groups = buildCompanyLeadGroups([
    lead({ leadId: "a", delistedBrands: ["95rm", "svg"] }),
    lead({ leadId: "b", delistedBrands: ["svg", "benton"] }),
  ]);

  assert.deepEqual(groups[0].delistedBrands, ["95rm", "svg", "benton"]);
});

test("an empty page gives no groups", () => {
  assert.deepEqual(buildCompanyLeadGroups([]), []);
});

test("brand summary: up to three shown in full", () => {
  assert.deepEqual(summarizeBrands([]), { text: "", hidden: 0 });
  assert.deepEqual(summarizeBrands(["SVG"]), { text: "SVG", hidden: 0 });
  assert.deepEqual(summarizeBrands(["95RM", "Benton", "SVG"]), {
    text: "95RM, Benton, SVG",
    hidden: 0,
  });
});

test("brand summary: more than three are counted, not listed", () => {
  assert.deepEqual(
    summarizeBrands(["95RM", "Benton", "SVG", "test-brand-4", "test-brand-5"]),
    { text: "95RM, Benton, SVG", hidden: 2 },
  );
});
