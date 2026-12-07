import { useEffect, useState } from "react";
import { CheckboxInput, Modal, Select, Textarea } from "@/components/ui";
import { showErrorToast, showSuccessToast } from "@/lib/toast";
import {
  useLeadSelectSource,
  type LeadPickerRow,
} from "@/features/level-2-update/_lib/hooks";
import {
  useCreateDelistedLead,
  useUpdateDelistedLeadReason,
  type DelistedLeadRow,
} from "../_lib/data";

// One dialog, two jobs: delist a new company (create) or edit the reason of a
// company that is already delisted (edit). Restore lives on the drawer.
export type DelistModalState =
  | { mode: "create" }
  | { mode: "edit"; row: DelistedLeadRow };

type DelistLeadModalProps = {
  state: DelistModalState | null;
  onClose: () => void;
};

export function DelistLeadModal({ state, onClose }: DelistLeadModalProps) {
  const [leadId, setLeadId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const createDelisted = useCreateDelistedLead();
  const updateReason = useUpdateDelistedLeadReason();
  const leadSelectSource = useLeadSelectSource();

  // The lead the user has picked, as its raw picker row, so the company-wide
  // effect can be named with the real company symbol/name rather than a
  // truncated dropdown label.
  //
  // Captured at the moment of the pick and held in state. It must not be
  // re-derived from the picker's lists: the Select clears its search text as
  // soon as an option is chosen, the search results empty out 300ms later, and
  // a lead found by searching (the normal path with tens of thousands of
  // leads) would stop resolving - which disabled the confirmation checkbox and
  // left "Delist Company" impossible to press.
  const [selectedLead, setSelectedLead] = useState<LeadPickerRow | null>(null);

  // Reset the form each time the dialog opens for a different job.
  useEffect(() => {
    if (!state) return;
    setLeadId("");
    setSelectedLead(null);
    setReason(state.mode === "edit" ? (state.row.delistedReason ?? "") : "");
    setConfirmed(false);
  }, [state]);

  if (!state) {
    return null;
  }

  const isEdit = state.mode === "edit";
  const companyLabel = selectedLead?.companySymbol || "this company";
  const isSaving = createDelisted.isPending || updateReason.isPending;
  const canSave = isEdit ? true : leadId !== "" && confirmed;

  const save = async () => {
    if (isSaving || !canSave) return;
    const trimmed = reason.trim() || null;
    try {
      if (state.mode === "create") {
        const result = await createDelisted.mutateAsync({ leadId, reason: trimmed });
        showSuccessToast(
          `Company delisted: ${result.leadsAffected} lead${
            result.leadsAffected === 1 ? "" : "s"
          } moved to Delisted.`,
        );
      } else {
        await updateReason.mutateAsync({ leadId: state.row.leadId, reason: trimmed });
        showSuccessToast("Delisting reason updated.");
      }
      onClose();
    } catch (error) {
      showErrorToast(error);
    }
  };

  return (
    <Modal
      isOpen
      title={isEdit ? "Edit delisting reason" : "Delist a company"}
      description={
        isEdit
          ? `The reason is shared by every lead at ${
              state.row.companyName || state.row.companySymbol || "this company"
            }.`
          : "Delisting is company-wide: every lead at the company is removed from the calling stream on every campaign. Restore undoes it."
      }
      onClose={onClose}
      secondaryAction={{
        label: "Cancel",
        variant: "secondary",
        onClick: onClose,
      }}
      primaryAction={{
        label: isSaving ? "Saving..." : isEdit ? "Save Reason" : "Delist Company",
        onClick: () => void save(),
        disabled: !canSave || isSaving,
      }}
    >
      <div className="grid gap-4">
        {!isEdit && (
          <Select
            label="Lead"
            value={leadId}
            options={leadSelectSource.options}
            placeholder={
              leadSelectSource.isLoading && leadSelectSource.options.length === 0
                ? "Loading leads..."
                : "Select a lead"
            }
            searchable
            searchPlaceholder="Search lead"
            searchValue={leadSelectSource.searchInput}
            onSearchChange={leadSelectSource.onSearchChange}
            filterOptionsLocally={false}
            onLoadMore={leadSelectSource.onLoadMore}
            hasMore={leadSelectSource.hasMore}
            isLoadingMore={leadSelectSource.isLoadingMore}
            isSearching={leadSelectSource.isSearching}
            onChange={(value) => {
              const nextId = String(value);
              setLeadId(nextId);
              // Resolve now, while the list the option came from is still
              // loaded (search results or the browse pages).
              setSelectedLead(
                leadSelectSource.remoteItems.find((lead) => lead.id === nextId) ??
                  leadSelectSource.browseItems.find((lead) => lead.id === nextId) ??
                  null,
              );
              setConfirmed(false);
            }}
            disabled={isSaving}
            // The modal renders its backdrop at z-index 1000, above the
            // dropdown's default layer. Without this, Headless UI portals the
            // options panel to <body> and it lands *behind* the backdrop —
            // greyed out and unclickable, which reads as "the leads never load".
            optionsClassName="z-[1200]!"
          />
        )}

        {!isEdit && selectedLead && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              {selectedLead.companySymbol
                ? `Company: ${selectedLead.companySymbol}`
                : "Company: (no symbol)"}
              {selectedLead.fullName ? ` — ${selectedLead.fullName}` : ""}
            </p>
            <p className="mt-1 text-amber-800 dark:text-amber-300">
              Every lead at this company will be moved to Delisted on every
              campaign and removed from the calling stream.
            </p>
          </div>
        )}

        {!isEdit && (
          <CheckboxInput
            label={
              selectedLead
                ? `I understand this delists every lead at ${companyLabel} on every campaign.`
                : "I understand delisting is company-wide and affects every campaign."
            }
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            // Gated on the pick itself, never on whether its row could be
            // resolved: an unresolved row only loses the company name above.
            disabled={leadId === "" || isSaving}
          />
        )}

        <Textarea
          label="Reason"
          rows={4}
          value={reason}
          placeholder="Why is this company delisted? (optional)"
          onChange={(event) => setReason(event.target.value)}
          disabled={isSaving}
        />
      </div>
    </Modal>
  );
}
