import { useQueryClient } from "@tanstack/react-query";
import { LeadPhonesPanel } from "./LeadPhonesPanel";
import type { useDrawerPhoneDetail } from "../_lib/use-drawer-phone-detail";

type Props = {
  leadId: string;
  detailQuery: ReturnType<typeof useDrawerPhoneDetail>;
};

/**
 * The "Phone Numbers" card from the All Leads drawer, for the other lead
 * drawers. Renders nothing until the detail has loaded.
 */
export function DrawerPhoneNumbersCard({ leadId, detailQuery }: Props) {
  const queryClient = useQueryClient();
  if (!detailQuery.data) return null;

  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-4 shadow-sm dark:border-slate-700 dark:bg-gray-800">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
        Phone Numbers
      </p>
      <div className="space-y-0">
        {/* Saves on its own, number by number - it must not flip the
            drawer into edit mode (the wrapper's onFocus does that). */}
        <div onFocus={(event) => event.stopPropagation()}>
          <LeadPhonesPanel
            leadId={leadId}
            phones={detailQuery.data.phones ?? []}
            nextPhoneId={detailQuery.data.nextPhone?.id ?? null}
            onChanged={() =>
              Promise.all([
                detailQuery.refetch(),
                // The list rows carry the preferred number, so refresh every
                // backoffice list along with the detail.
                queryClient.invalidateQueries({ queryKey: ["lead-call-detail"] }),
                queryClient.invalidateQueries({ queryKey: ["currently-hot"] }),
                queryClient.invalidateQueries({ queryKey: ["unassigned-hot"] }),
                queryClient.invalidateQueries({ queryKey: ["ever-been-hot"] }),
                queryClient.invalidateQueries({ queryKey: ["recent-interest"] }),
                queryClient.invalidateQueries({ queryKey: ["closed-contracts"] }),
                queryClient.invalidateQueries({ queryKey: ["leads", "directory"] }),
              ])
            }
          />
        </div>
      </div>
    </div>
  );
}
