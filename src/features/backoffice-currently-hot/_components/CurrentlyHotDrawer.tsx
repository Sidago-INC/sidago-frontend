

import {
  CompanySymbolBadge,
  DatePickerField,
  Drawer,
  EmailInput,
  Select,
  Textarea,
  TextInput,
  TimezoneBadge,
  TypeBadge,
} from "@/components/ui";
import type { Column } from "@/components/ui/Table";
import { getLeadDrawerTitle } from "@/features/backoffice-shared/constants";
import { PreferredPhoneHint } from "@/features/lead-phones/_components/PreferredPhoneHint";
import { DrawerPhoneNumbersCard } from "@/features/lead-phones/_components/DrawerPhoneNumbersCard";
import { useDrawerPhoneDetail } from "@/features/lead-phones/_lib/use-drawer-phone-detail";
import { LeadEmailsCard } from "@/features/lead-emails/_components/LeadEmailsCard";
import {
  type CompanyRow,
} from "@/features/companies/_lib/hooks";
import { useUsers } from "@/features/backoffice-shared/use-users";
import { openPrintFrame } from "@/lib/print-html";
import { useDrawerCompanyIdentity } from "@/features/backoffice-shared/use-drawer-company-select";
import {
  contactTypeHint,
  preferredPhoneLabel,
} from "@/features/lead-phones/_lib/format";
import { LEAD_TYPE_VALUES } from "@/types/lead-type.types";
import {
  useUpdateLead,
  type LeadPatchBody,
} from "@/features/backoffice-shared/use-update-lead";
import { showErrorToast, showSuccessToast } from "@/lib/toast";
import { getCallBackDateError, getMinCallBackDate } from "@/features/agent-calls/_lib/utils";
import {
  jsonEqualIgnoringKeys,
  resolveMarkVoidAgentSlug,
  toggleMarkVoid,
} from "@/features/agent-calls/_lib/markVoid";
import {
  EMPTY_EXTRA_BRAND_FORM,
  extraBrandStateToForm,
  getExtraBrandPatch,
  useExtraBrandAgents,
  type ExtraBrandFormState,
} from "@/features/backoffice-shared/extra-brand-columns";
import {
  formatHistoryCalls,
  formatHistoryNotes,
  historyForBrand,
  useLeadCallHistory,
  type LeadCallHistory,
} from "../_lib/use-lead-call-history";
import { useBrandName } from "@/hooks/useBrandCatalog";
import { useBrandsWithAgents } from "@/hooks/useBrandsWithAgents";
import { isLegacyBrandCode } from "@/lib/brands";
import { useAuth } from "@/providers/AuthProvider";
import { Check, ChevronDown, ChevronUp, Link, Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import {
  getLeadId,
  type LeadRow,
} from "../_lib/data";

type CurrentlyHotSvgDrawerProps = {
  data: LeadRow[];
  columns?: Column<LeadRow>[];
  variant: string;
  selectedIndex: number | null;
  onSelectedIndexChange: (index: number) => void;
  onClose: () => void;
};

const iconClass = "w-4 h-4 stroke-[2]";

type EditableDrawerState = {
  companyName: string;
  contactType: string;
  fullName: string;
  role: string;
  email: string;
  phone: string;
  notWorked: boolean;
  otherContacts: string;
  svgLeadType: string;
  svgToBeCalledBy: string;
  svgHistoryCalls: string;
  svgHistoryNotes: string;
  svgToBeCalledOn: string;
  bentonLeadType: string;
  bentonToBeCalledBy: string;
  bentonHistoryCalls: string;
  bentonHistoryNotes: string;
  bentonToBeCalledOn: string;
  extraBrand: ExtraBrandFormState;
};

function getEditableState(
  row: LeadRow,
  variant: string,
  history?: LeadCallHistory,
): EditableDrawerState {
  const svgEntries = historyForBrand(history, "svg");
  const bentonEntries = historyForBrand(history, "benton");
  return {
    companyName: row.companyName,
    contactType: row.contactType,
    fullName: row.fullName,
    role: row.role ?? "",
    email: row.email,
    phone: row.phone,
    notWorked: row.notWorked ?? false,
    otherContacts: "",
    svgLeadType: row.svgLeadType,
    svgToBeCalledBy: row.svgToBeCalledBy,
    svgHistoryCalls: formatHistoryCalls(svgEntries),
    svgHistoryNotes: formatHistoryNotes(svgEntries),
    svgToBeCalledOn: row.svgFollowUpDate ?? "",
    bentonLeadType: row.bentonLeadType,
    bentonToBeCalledBy: row.bentonToBeCalledBy,
    bentonHistoryCalls: formatHistoryCalls(bentonEntries),
    bentonHistoryNotes: formatHistoryNotes(bentonEntries),
    bentonToBeCalledOn: row.bentonFollowUpDate ?? "",
    extraBrand: isLegacyBrandCode(variant)
      ? EMPTY_EXTRA_BRAND_FORM
      : extraBrandStateToForm(row.extraBrandStates?.[variant]),
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function ToggleField({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={
          checked
            ? "flex h-8 w-8 cursor-pointer items-center justify-center rounded bg-emerald-100 text-emerald-700 transition hover:bg-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/70"
            : "flex h-8 w-8 cursor-pointer items-center justify-center rounded bg-slate-100 text-slate-400 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-slate-700"
        }
      >
        <Check size={16} />
      </button>
    </div>
  );
}

function buildLeadCompanyRow(row: LeadRow): CompanyRow | null {
  const name = row.companyName?.trim();
  if (!name) return null;

  return {
    id: "",
    symbol: row.companySymbol ?? null,
    name,
    label: row.companySymbol ? `${row.companySymbol} - ${name}` : name,
    timezone: row.timezone ?? null,
    country: null,
    description: null,
    estimatedMarketcap: null,
    city: null,
    state: null,
    zip: null,
    primaryVenue: null,
    website: null,
    twitter: null,
    createdAt: null,
    updatedAt: null,
  };
}

export function CurrentlyHotDrawer({
  data,
  columns,
  variant,
  selectedIndex,
  onSelectedIndexChange,
  onClose,
}: CurrentlyHotSvgDrawerProps) {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const [copied, setCopied] = useState(false);
  const [svgToBeCalledOnError, setSvgToBeCalledOnError] = useState<string>();
  const [bentonToBeCalledOnError, setBentonToBeCalledOnError] =
    useState<string>();
  const [extraToBeCalledOnError, setExtraToBeCalledOnError] =
    useState<string>();
  const { user } = useAuth();
  const { data: brandsWithAgents } = useBrandsWithAgents(user?.role);
  const isExtraVariant = !isLegacyBrandCode(variant);
  const brandName = useBrandName(variant);
  const variantAgents = useExtraBrandAgents(isExtraVariant ? [variant] : [])[
    variant
  ];
  const [formState, setFormState] = useState<{
    key: string;
    value: EditableDrawerState;
  } | null>(null);

  const row = selectedIndex === null ? null : (data[selectedIndex] ?? null);
  const rowKey = row?.email ?? "";
  const drawerOpen = row !== null && selectedIndex !== null;
  const { data: callHistory } = useLeadCallHistory(row?.leadId);
  const initialForm = useMemo(
    () => (row ? getEditableState(row, variant, callHistory) : null),
    [row, variant, callHistory],
  );
  const form = formState?.key === rowKey ? formState.value : initialForm;
  const phoneDetailQuery = useDrawerPhoneDetail(
    row?.leadId,
    variant,
    row
      ? isExtraVariant
        ? row.extraBrandStates?.[variant]?.toBeCalledBy
        : variant === "svg"
          ? row.svgToBeCalledBy
          : row.bentonToBeCalledBy
      : undefined,
    drawerOpen,
  );
  // The phone field mirrors the preferred number, which the Phone Numbers card
  // changes on its own. Follow the saved value whenever it changes so a Save
  // never sends back a number that was just made non-preferred.
  const savedPhone = initialForm?.phone;
  useEffect(() => {
    if (savedPhone === undefined) return;
    setFormState((current) =>
      current && current.key === rowKey && current.value.phone !== savedPhone
        ? { ...current, value: { ...current.value, phone: savedPhone } }
        : current,
    );
  }, [rowKey, savedPhone]);

  // Replaced a searchable company picker plus two pieces of pinned state, four
  // effects and three queries that could settle in any order. Re-linking a lead
  // to a different company was removed from the detail panels on the customer's
  // instruction; this only resolves what to display.
  const { displayCompanySymbol, displayTimezone } = useDrawerCompanyIdentity({
    drawerOpen,
    rowCompanySymbol: row?.companySymbol,
    rowCompanyName: row?.companyName,
    rowTimezone: row?.timezone,
  });
  const updateLead = useUpdateLead();
  const isDirty = useMemo(() => {
    if (!form || !initialForm) return false;
    // History fields are read-only here (not saved), so they never make the form dirty.
    return !jsonEqualIgnoringKeys(form, initialForm, [
      "notWorked",
      "svgHistoryCalls",
      "svgHistoryNotes",
      "bentonHistoryCalls",
      "bentonHistoryNotes",
    ]);
  }, [form, initialForm]);


  const svgAgentsQuery = useUsers("svg");
  const bentonAgentsQuery = useUsers("benton");
  const svgAgentOptions = useMemo(
    () =>
      (svgAgentsQuery.data ?? []).map((agent) => ({
        label: agent.name,
        value: agent.name,
      })),
    [svgAgentsQuery.data],
  );
  const bentonAgentOptions = useMemo(
    () =>
      (bentonAgentsQuery.data ?? []).map((agent) => ({
        label: agent.name,
        value: agent.name,
      })),
    [bentonAgentsQuery.data],
  );
  const leadTypeOptions = useMemo(
    () => LEAD_TYPE_VALUES.map((value) => ({ label: value, value })),
    [],
  );

  const detailItems = useMemo(() => {
    if (!row) return [];

    return (columns ?? []).map((column) => {
      const resolvedValue = column.getValue
        ? column.getValue(row)
        : row[column.key as keyof LeadRow];

      return {
        label: column.title,
        value:
          typeof resolvedValue === "string" || typeof resolvedValue === "number"
            ? String(resolvedValue)
            : resolvedValue == null
              ? "-"
              : String(resolvedValue),
      };
    });
  }, [columns, row]);

  const drawerUrl = useMemo(() => {
    if (!row || typeof window === "undefined") return "";

    const params = new URLSearchParams(searchParams.toString());
    params.set("lead", getLeadId(row));

    return `${window.location.origin}${pathname}?${params.toString()}`;
  }, [pathname, row, searchParams]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    setSvgToBeCalledOnError(undefined);
    setBentonToBeCalledOnError(undefined);
    setExtraToBeCalledOnError(undefined);
  }, [rowKey]);

  if (!row || selectedIndex === null || !form) return null;

  const currentIndex = selectedIndex;

  const goToIndex = (index: number) => {
    onSelectedIndexChange(index);
  };

  const updateForm = <Key extends keyof EditableDrawerState>(
    key: Key,
    value: EditableDrawerState[Key],
  ) => {
    setFormState((current) => ({
      key: rowKey,
      value: {
        ...(current?.key === rowKey && current.value ? current.value : form),
        [key]: value,
      },
    }));
  };

  const handleNotWorkedChange = async (checked: boolean) => {
    if (!row?.leadId) {
      showErrorToast(new Error("Cannot update: this row has no leadId."));
      return;
    }

    updateForm("notWorked", checked);
    if (!checked) return;

    const voidAgentSlug = isExtraVariant
      ? resolveMarkVoidAgentSlug(
          brandsWithAgents,
          variant,
          form?.extraBrand.toBeCalledBy,
        )
      : variant;
    if (!voidAgentSlug) {
      updateForm("notWorked", false);
      showErrorToast(
        new Error(
          `Cannot mark void: no agent is configured for the ${brandName} brand.`,
        ),
      );
      return;
    }

    const ok = await toggleMarkVoid(voidAgentSlug, row.leadId, checked, {
      successMessage: "Lead marked as no longer working at the company.",
    });
    if (!ok) {
      updateForm("notWorked", false);
    }
  };

  const handleReset = () => {
    setFormState(null);
    setSvgToBeCalledOnError(undefined);
    setBentonToBeCalledOnError(undefined);
    setExtraToBeCalledOnError(undefined);
  };

  const handleSvgToBeCalledOnChange = (value: string) => {
    const error = getCallBackDateError(value, "");
    setSvgToBeCalledOnError(error);
    if (error) return;
    updateForm("svgToBeCalledOn", value);
  };

  const handleBentonToBeCalledOnChange = (value: string) => {
    const error = getCallBackDateError(value, "");
    setBentonToBeCalledOnError(error);
    if (error) return;
    updateForm("bentonToBeCalledOn", value);
  };

  const variantLastCalledDate =
    row.extraBrandStates?.[variant]?.lastCalledDate?.slice(0, 10) ?? "";

  const handleExtraToBeCalledOnChange = (value: string) => {
    const error = getCallBackDateError(value, variantLastCalledDate);
    setExtraToBeCalledOnError(error);
    if (error) return;
    updateForm("extraBrand", { ...form.extraBrand, toBeCalledOn: value });
  };

  const handleSave = async () => {
    if (!row || !form || !initialForm) return;

    if (!row.leadId) {
      showErrorToast(
        new Error("Cannot save: this row has no leadId (mock data?)"),
      );
      return;
    }

    const svgDateError = isExtraVariant
      ? undefined
      : getCallBackDateError(form.svgToBeCalledOn, "");
    const bentonDateError = isExtraVariant
      ? undefined
      : getCallBackDateError(form.bentonToBeCalledOn, "");
    if (svgDateError || bentonDateError) {
      setSvgToBeCalledOnError(svgDateError);
      setBentonToBeCalledOnError(bentonDateError);
      showErrorToast(new Error(svgDateError || bentonDateError));
      return;
    }

    const body: LeadPatchBody = {};
    const leadDiff: NonNullable<LeadPatchBody["lead"]> = {};

    if (form.fullName !== initialForm.fullName) leadDiff.full_name = form.fullName;
    if (form.phone !== initialForm.phone) leadDiff.phone = form.phone;
    if (form.email !== initialForm.email) leadDiff.email = form.email;
    if (form.role !== initialForm.role) leadDiff.role = form.role;
    if (form.companyName !== initialForm.companyName) {
      leadDiff.company_name = form.companyName;
    }

    if (Object.keys(leadDiff).length > 0) body.lead = leadDiff;

    const brandStates: NonNullable<LeadPatchBody["brandStates"]> = {};

    const svgDiff: NonNullable<NonNullable<LeadPatchBody["brandStates"]>["svg"]> =
      {};
    if (form.svgLeadType !== initialForm.svgLeadType) {
      svgDiff.lead_type = form.svgLeadType;
    }
    if (form.svgToBeCalledBy !== initialForm.svgToBeCalledBy) {
      svgDiff.to_be_called_by = form.svgToBeCalledBy || null;
    }
    if (form.svgToBeCalledOn !== initialForm.svgToBeCalledOn) {
      svgDiff.follow_up_date = form.svgToBeCalledOn || null;
    }
    if (Object.keys(svgDiff).length > 0) brandStates.svg = svgDiff;

    const bentonDiff: NonNullable<
      NonNullable<LeadPatchBody["brandStates"]>["benton"]
    > = {};
    if (form.bentonLeadType !== initialForm.bentonLeadType) {
      bentonDiff.lead_type = form.bentonLeadType;
    }
    if (form.bentonToBeCalledBy !== initialForm.bentonToBeCalledBy) {
      bentonDiff.to_be_called_by = form.bentonToBeCalledBy || null;
    }
    if (form.bentonToBeCalledOn !== initialForm.bentonToBeCalledOn) {
      bentonDiff.follow_up_date = form.bentonToBeCalledOn || null;
    }
    if (Object.keys(bentonDiff).length > 0) brandStates.benton = bentonDiff;

    if (isExtraVariant) {
      const extraDiff = getExtraBrandPatch(
        variant,
        form.extraBrand,
        initialForm.extraBrand,
      );
      if (extraDiff) brandStates.others = [extraDiff];
    }

    if (Object.keys(brandStates).length > 0) body.brandStates = brandStates;

    if (!body.lead && !body.brandStates) {
      showErrorToast(new Error("No changes to save"));
      return;
    }

    try {
      await updateLead.mutateAsync({ leadId: row.leadId, body });
      showSuccessToast("Lead updated");
      setFormState(null);
    } catch (err) {
      showErrorToast(err);
    }
  };

  const handleCopyUrl = async () => {
    if (!drawerUrl) return;

    await navigator.clipboard.writeText(drawerUrl);
    setCopied(true);
  };

  const handlePrint = () => {
    if (typeof window === "undefined") return;

    const printWindow = openPrintFrame();
    if (!printWindow) return;

    const rowsMarkup = detailItems
      .map(
        (item) => `
          <tr>
            <td style="width:38%;border:1px solid #cbd5e1;padding:10px;font-weight:600;background:#f8fafc;">
              ${escapeHtml(item.label)}
            </td>
            <td style="border:1px solid #cbd5e1;padding:10px;">
              ${escapeHtml(item.value || "-")}
            </td>
          </tr>
        `,
      )
      .join("");

    printWindow.document.write(`
      <html>
        <head>
          <title>${escapeHtml(row.companyName)} | Lead</title>
        </head>
        <body style="font-family:Arial,sans-serif;padding:24px;color:#0f172a;">
          <h1>${escapeHtml(row.companyName)}</h1>
          <p style="margin-bottom:20px;color:#475569;">
            ${escapeHtml(row.fullName)} | ${escapeHtml(row.email)}
          </p>
          <table style="width:100%;border-collapse:collapse;">
            ${rowsMarkup}
          </table>
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  return (
    <Drawer
      isOpen={selectedIndex !== null}
      onClose={onClose}
      direction="right"
      size="560px"
      header={
        <div className="flex w-full items-center justify-between gap-4">
          {/* LEFT */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => goToIndex(currentIndex - 1)}
              disabled={currentIndex <= 0}
              className="group flex h-7 w-7 items-center justify-center rounded border cursor-pointer border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronUp
                className={`${iconClass} group-hover:-translate-y-0.5 transition`}
              />
            </button>

            <button
              onClick={() => goToIndex(currentIndex + 1)}
              disabled={currentIndex >= data.length - 1}
              className="group flex h-7 w-7 items-center justify-center rounded border cursor-pointer border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronDown
                className={`${iconClass} group-hover:translate-y-0.5 transition`}
              />
            </button>

            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {getLeadDrawerTitle({
                  companySymbol: displayCompanySymbol,
                  companyName: form.companyName,
                  fullName: form.fullName,
                })}
              </p>
            </div>
          </div>

          {/* RIGHT */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              title="Print"
              className="group flex h-7 w-7 items-center justify-center rounded border cursor-pointer border-slate-200 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Printer
                className={`${iconClass} group-hover:scale-110 transition`}
              />
            </button>
            <button
              onClick={handleCopyUrl}
              title={copied ? "Copied!" : "Copy URL"}
              aria-label={copied ? "Link copied" : "Copy link to this lead"}
              className="group flex h-7 w-7 items-center justify-center rounded border cursor-pointer border-slate-200 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {copied ? (
                <Check className={`${iconClass} text-emerald-500`} />
              ) : (
                <Link className={`${iconClass} group-hover:scale-110 transition`} />
              )}
            </button>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2 m-4">
          <button
            type="button"
            onClick={handleReset}
            disabled={!isDirty || updateLead.isPending}
            className="cursor-pointer rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || updateLead.isPending || !row?.leadId}
            className="cursor-pointer rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {updateLead.isPending ? "Saving..." : "Save"}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <DetailCard>
          <div className="flex items-end gap-3">
            <CompanySymbolBadge
              symbol={displayCompanySymbol}
              index={data.findIndex((item) => item.email === row.email)}
              className="rounded"
              maxWidth="7.5rem"
            />
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-[10px] uppercase tracking-widest text-slate-400">
                Company
              </p>
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {form.companyName || "—"}
              </p>
            </div>
            <TimezoneBadge timezone={displayTimezone} className="shrink-0" />
          </div>
        </DetailCard>

        <DetailCard label="Personal Details">
          <EditableField label="Full Name">
            <TextInput
              value={form.fullName}
              onChange={(event) => updateForm("fullName", event.target.value)}
              className="text-xs font-semibold"
            />
          </EditableField>
          <EditableField label="Role">
            <TextInput
              value={form.role}
              onChange={(event) => updateForm("role", event.target.value)}
              className="text-xs font-semibold"
            />
          </EditableField>
          {/* Typing a new number here replaces the PREFERRED number: the old
              one is retired, not lost. Other numbers are managed in the
              Phone Numbers card below. */}
          <EditableField label={preferredPhoneLabel(phoneDetailQuery.data?.phones)}>
            <TextInput
              value={form.phone}
              onChange={(event) => updateForm("phone", event.target.value)}
              className="text-xs font-semibold"
            />
          </EditableField>
          <PreferredPhoneHint />
          <EditableField label="Email" align="stack">
            <LeadEmailsCard
              leadId={row.leadId}
              confirmMethod="agent_promoted"
              fallback={
                <EmailInput
                  value={form.email}
                  onChange={(event) => updateForm("email", event.target.value)}
                  className="text-xs font-semibold"
                />
              }
            />
          </EditableField>
        </DetailCard>

        {row.leadId ? (
          <DrawerPhoneNumbersCard
            leadId={row.leadId}
            detailQuery={phoneDetailQuery}
          />
        ) : null}

        <DetailCard label="Lead Details">
          {/* Read-only: the contact type of the number the lead is being called
              on, set by the server (see contactTypeHint). */}
          <EditableField label="Contact Type">
            <TextInput
              value={form.contactType || "-"}
              readOnly
              title={contactTypeHint()}
              className="cursor-default bg-slate-100/80 text-xs font-semibold dark:bg-slate-900/50"
            />
          </EditableField>
          <div className="py-1.5">
            <ToggleField
              label="Not Work Anymore"
              checked={form.notWorked}
              onChange={handleNotWorkedChange}
            />
          </div>
        </DetailCard>

        <DetailCard label="Other Contacts">
          <EditableField label="Contacts" align="stack">
            <Textarea
              value={form.otherContacts}
              onChange={(event) =>
                updateForm("otherContacts", event.target.value)
              }
              className="text-xs font-semibold leading-5"
            />
          </EditableField>
        </DetailCard>

        {isExtraVariant ? (
          <DetailCard label={`${brandName} Details`}>
            <EditableField label="Lead Type">
              <Select
                value={form.extraBrand.leadType}
                onChange={(value) =>
                  updateForm("extraBrand", {
                    ...form.extraBrand,
                    leadType: String(value),
                  })
                }
                options={leadTypeOptions}
                placeholder="Select lead type"
                className="py-1.5 text-xs"
              />
            </EditableField>
            <EditableField label="To Be Called By">
              <Select
                value={form.extraBrand.toBeCalledBy}
                onChange={(value) =>
                  updateForm("extraBrand", {
                    ...form.extraBrand,
                    toBeCalledBy: String(value),
                  })
                }
                options={variantAgents?.options ?? []}
                placeholder={
                  variantAgents?.isLoading
                    ? "Loading agents..."
                    : "Select assignee"
                }
                disabled={variantAgents?.isLoading}
                searchable
                searchPlaceholder="Search agent"
                className="py-1.5 text-xs"
              />
            </EditableField>
            <EditableField label="To Be Called On">
              <DatePickerField
                value={form.extraBrand.toBeCalledOn}
                onChange={handleExtraToBeCalledOnChange}
                minDate={getMinCallBackDate(variantLastCalledDate)}
                error={extraToBeCalledOnError}
                className="text-xs font-semibold"
              />
            </EditableField>
            <EditableField label="Last Called Date">
              <TextInput
                value={variantLastCalledDate || "-"}
                readOnly
                className="cursor-default bg-slate-100/80 text-xs font-semibold dark:bg-slate-900/50"
              />
            </EditableField>
          </DetailCard>
        ) : (
          <>
        <DetailCard label="SVG Details">
          <EditableField label="Lead Type">
            <Select
              value={form.svgLeadType}
              onChange={(value) => updateForm("svgLeadType", String(value))}
              options={leadTypeOptions}
              placeholder="Select lead type"
              className="py-1.5 text-xs"
            />
          </EditableField>
          <EditableField label="To Be Called By">
            <Select
              value={form.svgToBeCalledBy}
              onChange={(value) => updateForm("svgToBeCalledBy", String(value))}
              options={svgAgentOptions}
              placeholder={
                svgAgentsQuery.isLoading ? "Loading agents..." : "Select assignee"
              }
              disabled={svgAgentsQuery.isLoading}
              searchable
              searchPlaceholder="Search agent"
              className="py-1.5 text-xs"
            />
          </EditableField>
          <EditableField label="To Be Called On">
            <DatePickerField
              value={form.svgToBeCalledOn}
              onChange={handleSvgToBeCalledOnChange}
              minDate={getMinCallBackDate("")}
              error={svgToBeCalledOnError}
              className="text-xs font-semibold"
            />
          </EditableField>
          <EditableField label="History Calls" align="stack">
            <Textarea
              value={form.svgHistoryCalls}
              readOnly
              rows={4}
              className="cursor-default resize-none bg-slate-100/80 text-xs font-semibold leading-5 dark:bg-slate-900/50"
            />
          </EditableField>
          <EditableField label="History Notes" align="stack">
            <Textarea
              value={form.svgHistoryNotes}
              readOnly
              rows={4}
              className="cursor-default resize-none bg-slate-100/80 text-xs font-semibold leading-5 dark:bg-slate-900/50"
            />
          </EditableField>
        </DetailCard>

        <DetailCard label="Benton Details">
          <EditableField label="Lead Type">
            <Select
              value={form.bentonLeadType}
              onChange={(value) => updateForm("bentonLeadType", String(value))}
              options={leadTypeOptions}
              placeholder="Select lead type"
              className="py-1.5 text-xs"
            />
          </EditableField>
          <EditableField label="To Be Called By">
            <Select
              value={form.bentonToBeCalledBy}
              onChange={(value) =>
                updateForm("bentonToBeCalledBy", String(value))
              }
              options={bentonAgentOptions}
              placeholder={
                bentonAgentsQuery.isLoading
                  ? "Loading agents..."
                  : "Select assignee"
              }
              disabled={bentonAgentsQuery.isLoading}
              searchable
              searchPlaceholder="Search agent"
              className="py-1.5 text-xs"
            />
          </EditableField>
          <EditableField label="To Be Called On">
            <DatePickerField
              value={form.bentonToBeCalledOn}
              onChange={handleBentonToBeCalledOnChange}
              minDate={getMinCallBackDate("")}
              error={bentonToBeCalledOnError}
              className="text-xs font-semibold"
            />
          </EditableField>
          <EditableField label="History Calls" align="stack">
            <Textarea
              value={form.bentonHistoryCalls}
              readOnly
              rows={4}
              className="cursor-default resize-none bg-slate-100/80 text-xs font-semibold leading-5 dark:bg-slate-900/50"
            />
          </EditableField>
          <EditableField label="History Notes" align="stack">
            <Textarea
              value={form.bentonHistoryNotes}
              readOnly
              rows={4}
              className="cursor-default resize-none bg-slate-100/80 text-xs font-semibold leading-5 dark:bg-slate-900/50"
            />
          </EditableField>
        </DetailCard>
          </>
        )}

        <DetailCard label="Associated Contacts">
          <DetailCard label={form.companyName}>
            <AssociationDetail
              label="Contact Type"
              value={<TypeBadge value={form.contactType} kind="contact" />}
            />
            {isExtraVariant ? (
              <AssociationDetail
                label={`${brandName} Lead Type`}
                value={
                  <TypeBadge value={form.extraBrand.leadType} kind="lead" />
                }
              />
            ) : (
              <>
            <AssociationDetail
              label="SVG Lead Type"
              value={<TypeBadge value={form.svgLeadType} kind="lead" />}
            />
            <AssociationDetail
              label="Benton Lead Type"
              value={<TypeBadge value={form.bentonLeadType} kind="lead" />}
            />
              </>
            )}
          </DetailCard>
        </DetailCard>
      </div>
    </Drawer>
  );
}

function DetailCard({
  label,
  children,
}: {
  label?: string | React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-4 shadow-sm dark:border-slate-700 dark:bg-gray-800">
      {typeof label === "string" ? (
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          {label}
        </p>
      ) : (
        <>{label}</>
      )}
      <div className="space-y-0">{children}</div>
    </div>
  );
}

function EditableField({
  label,
  children,
  align = "row",
}: {
  label: string;
  children: React.ReactNode;
  align?: "row" | "stack";
}) {
  return (
    <div
      className={
        align === "stack"
          ? "space-y-1 py-2"
          : "flex items-center justify-between gap-4 py-1.5"
      }
    >
      <p className="shrink-0 text-[10px] uppercase tracking-widest text-slate-400">
        {label}
      </p>
      <div className={align === "stack" ? "w-full" : "min-w-0 w-64 max-w-[65%]"}>
        {children}
      </div>
    </div>
  );
}

function AssociationDetail({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <p className="shrink-0 text-[10px] uppercase tracking-widest text-slate-400">
        {label}
      </p>
      <div className="min-w-0 text-right text-xs font-semibold text-slate-600 dark:text-slate-200">
        {value}
      </div>
    </div>
  );
}
