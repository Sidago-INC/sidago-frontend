

import {
  Card,
  CardContent,
  EmailListField,
  PhoneListField,
  Select,
  TextInput,
  Textarea,
  type PhoneEntry,
} from "@/components/ui";
import { createLead } from "../_lib/hooks";
import { showErrorToast, showSuccessToast } from "@/lib/toast";
import { validateForm } from "@/lib/validation";
import {
  leadCreateValidationSchema,
  validatePhonesList,
  type LeadCreateFormValues,
} from "@/lib/validation/lead-create";
import { useCompanyIdSelectSource } from "@/features/companies/_lib/hooks";
import { announceNumberChecks } from "@/features/lead-phones/_lib/verification";
import { Link, useNavigate } from "react-router-dom";
import {
  repeatedAddresses,
  useEmailAvailability,
} from "../_lib/email-availability";
import { useMemo, useState } from "react";

const blankForm: LeadCreateFormValues = {
  companyId: "",
  fullName: "",
  phone: "",
  phoneExtension: "",
  email: "",
  role: "",
  otherContacts: "",
};

const inputClassName = "h-10 rounded text-sm";

// Wider trigger so labels like "NASDAQ:CHDN - Churchill Downs Incorporated"
// fit instead of truncating to the exchange. Mirrors the lead picker on the
// Level 2 Update page.
const companySelectClass =
  "h-10 min-w-[18rem] rounded border-slate-200 text-sm dark:border-slate-700";

// The Select panel inherits the trigger width via --button-width. Pin it
// wider so the dropdown can show the full label even on narrow triggers.
const companySelectOptionsClass =
  "z-[300] !w-[26rem] max-w-[90vw] max-h-72 rounded-xl border-slate-200 p-1 shadow-xl dark:border-slate-700 dark:bg-slate-950";

export function AddLeadForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState<LeadCreateFormValues>(blankForm);
  const [phones, setPhones] = useState<PhoneEntry[]>([
    { phone: "", phoneExtension: "" },
  ]);
  const [errors, setErrors] = useState<
    Partial<Record<keyof LeadCreateFormValues, string>>
  >({});
  const [isSaving, setIsSaving] = useState(false);

  const companySelectSource = useCompanyIdSelectSource();
  // One address, one lead: checked as the user types, and again on save.
  const emailCheck = useEmailAvailability(form.email);
  const repeated = repeatedAddresses(form.email);

  const normalizedPhones = useMemo(
    () =>
      phones.map((p) => ({
        phone: p.phone.trim(),
        phoneExtension: p.phoneExtension.trim(),
      })),
    [phones],
  );

  const normalizedForm = useMemo(
    () => ({
      companyId: form.companyId,
      fullName: form.fullName.trim(),
      phone: normalizedPhones[0]?.phone ?? form.phone.trim(),
      phoneExtension:
        normalizedPhones[0]?.phoneExtension ?? form.phoneExtension.trim(),
      email: form.email.trim(),
      role: form.role.trim(),
      otherContacts: form.otherContacts.trim(),
    }),
    [form, normalizedPhones],
  );

  const updateField = (field: keyof LeadCreateFormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const updatePhones = (newPhones: PhoneEntry[]) => {
    setPhones(newPhones);
    const primaryPhone = newPhones[0]?.phone ?? "";
    const primaryExt = newPhones[0]?.phoneExtension ?? "";
    setForm((current) => ({
      ...current,
      phone: primaryPhone,
      phoneExtension: primaryExt,
    }));
    setErrors((current) => ({
      ...current,
      phone: undefined,
      phoneExtension: undefined,
    }));
  };

  const handleClear = () => {
    setForm(blankForm);
    setPhones([{ phone: "", phoneExtension: "" }]);
    setErrors({});
  };

  const handleSave = async () => {
    const nextErrors = validateForm(normalizedForm, leadCreateValidationSchema);
    const phonesError = validatePhonesList(normalizedPhones);
    if (phonesError && !nextErrors.phone) {
      nextErrors.phone = phonesError;
    }

    if (!nextErrors.email && repeated.length > 0) {
      nextErrors.email = `Each address can be entered once: ${repeated.join(", ")}`;
    }
    // An address already on another lead blocks the save. The server enforces
    // the same rule; this check stops it before the request is sent.
    if (!nextErrors.email && emailCheck.conflicts.length > 0) {
      const names = emailCheck.conflicts.map((c) => c.address).join(", ");
      nextErrors.email = `Already used by another lead: ${names}. Use the existing lead instead.`;
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    try {
      const response = await createLead({
        companyId: normalizedForm.companyId,
        fullName: normalizedForm.fullName,
        phone: normalizedForm.phone,
        phoneExtension: normalizedForm.phoneExtension,
        phones: normalizedPhones.filter((p) => p.phone !== ""),
        email: normalizedForm.email,
        role: normalizedForm.role,
        otherContacts: normalizedForm.otherContacts || undefined,
      });

      setForm(blankForm);
      setPhones([{ phone: "", phoneExtension: "" }]);
      setErrors({});
      showSuccessToast(`Lead "${response.fullName}" saved.`);
      announceNumberChecks(response.numberChecks);
      navigate(`/leads?lead=${encodeURIComponent(response.id)}`);
    } catch (err) {
      // The backend re-checks every address against every lead; show its
      // answer on the field, not only in a toast.
      const e = err as { code?: string; message?: string[] };
      if (e?.code === "EMAIL_IN_USE" || e?.code === "EMAIL_REPEATED") {
        setErrors((current) => ({
          ...current,
          email: e.message?.join(" ") ?? "This email address is already in use.",
        }));
      }
      showErrorToast(err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 lg:px-6">
      <Card className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <CardContent className="p-0">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-700 sm:px-6">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Add Lead
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Attach a new contact to a company. Saving writes the lead to the
              database immediately.
            </p>
          </div>

          <div className="grid gap-5 px-5 py-5 sm:px-6 sm:py-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium">
                  Company
                </label>
                <Select
                  value={form.companyId}
                  options={companySelectSource.options}
                  onChange={(value) => updateField("companyId", String(value))}
                  placeholder={
                    companySelectSource.isLoading &&
                    companySelectSource.options.length === 0
                      ? "Loading companies..."
                      : "Select a company"
                  }
                  searchable
                  searchPlaceholder="Search company"
                  searchValue={companySelectSource.searchInput}
                  onSearchChange={companySelectSource.onSearchChange}
                  filterOptionsLocally={false}
                  onLoadMore={companySelectSource.onLoadMore}
                  hasMore={companySelectSource.hasMore}
                  isLoadingMore={companySelectSource.isLoadingMore}
                  isSearching={companySelectSource.isSearching}
                  className={companySelectClass}
                  optionsClassName={companySelectOptionsClass}
                  error={errors.companyId}
                />
              </div>
              <TextInput
                label="Full Name"
                value={form.fullName}
                onChange={(event) =>
                  updateField("fullName", event.target.value)
                }
                error={errors.fullName}
                className={inputClassName}
                wrapperClassName="md:col-span-2"
              />
              <div className="md:col-span-2">
                <PhoneListField
                  values={phones}
                  onChange={updatePhones}
                  error={errors.phone}
                  required
                />
              </div>
              <div>
                <EmailListField
                  value={form.email}
                  onChange={(value) => updateField("email", value)}
                  error={errors.email}
                  inputClassName={inputClassName}
                />
                {emailCheck.conflicts.length > 0 ? (
                  <ul
                    role="status"
                    className="mt-2 space-y-1 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300"
                  >
                    {emailCheck.conflicts.map((c) => (
                      <li key={`${c.address}-${c.leadId}`}>
                        <span className="font-medium">{c.address}</span> is
                        already used by{" "}
                        <Link
                          to={`/leads?lead=${encodeURIComponent(c.leadId)}`}
                          className="underline"
                        >
                          {c.leadName ?? "another lead"}
                        </Link>
                        {c.companyName ? ` (${c.companyName})` : ""}. Saving is
                        blocked; open the existing lead instead.
                      </li>
                    ))}
                  </ul>
                ) : repeated.length > 0 ? (
                  <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">
                    {repeated.join(", ")} is entered more than once.
                  </p>
                ) : null}
              </div>
              <TextInput
                label="Role"
                value={form.role}
                onChange={(event) => updateField("role", event.target.value)}
                error={errors.role}
                className={inputClassName}
              />
              <div className="md:col-span-2">
                <Textarea
                  label="Other Contacts (optional)"
                  value={form.otherContacts}
                  onChange={(event) =>
                    updateField("otherContacts", event.target.value)
                  }
                  error={errors.otherContacts}
                  rows={3}
                  placeholder="Additional phone numbers, alternate contacts, notes…"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-row justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-700 sm:px-6">
            <button
              type="button"
              onClick={handleClear}
              disabled={isSaving}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded border border-slate-200 px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || emailCheck.conflicts.length > 0}
              title={
                emailCheck.conflicts.length > 0
                  ? "An email address already belongs to another lead"
                  : undefined
              }
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? "Saving..." : "Save Lead"}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
