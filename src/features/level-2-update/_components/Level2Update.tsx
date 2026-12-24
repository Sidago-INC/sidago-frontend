import {
  Badge,
  Button,
  CampaignBadge,
  Confirmation,
  DatePickerField,
  Modal,
  Select,
  Table,
  Textarea,
  TypeBadge,
} from "@/components/ui";
import { type Column } from "@/components/ui/Table";
import clsx from "clsx";
import {
  Ban,
  CircleCheck,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatEasternDateTime } from "@/lib/est";
import type { BRAND } from "@/types/brand.types";
import type { LEAD_TYPE } from "@/types/lead-type.types";
import {
  showErrorToast,
  showInfoToast,
  showSuccessToast,
} from "@/lib/toast";
import { useUsers } from "@/features/backoffice-shared/use-users";
import { useExtraBrandAgents } from "@/features/backoffice-shared/extra-brand-columns";
import { useExtraBrands } from "@/hooks/useBrandCatalog";
import {
  getCallBackDateError,
  getMinCallBackDate,
} from "@/features/agent-calls/_lib/utils";
import { diffDraftPatch } from "../_lib/draft-patch";
import {
  boardRowToUpdateRow,
  brandCodeFor,
  buildLevel2CampaignOptions,
  createEmptyLevel2UpdateRow,
  isLoggedRow,
  isPendingRow,
  level2ResultUpdateOptions,
  type Level2UpdateRow,
} from "../_lib/data";
import {
  useCreateLevel2Draft,
  useDeleteLevel2Draft,
  usePatchLevel2Draft,
  useLevel2Board,
  type Level2DraftPatch,
} from "../_lib/board";
import {
  useLeadSelectSource,
  useLogLevel2Result,
  waitForLevel2Result,
} from "../_lib/hooks";
import {
  buildRevertMessage,
  useRevertLevel2Result,
} from "@/features/level-2-shared/revert";
import {
  useDelistCompany,
  useRestoreCompany,
  useUpdateDelistingReason,
} from "../_lib/delisting";

const delistIconButtonClass =
  "inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900";

function formatDelistedAt(value: string): string {
  if (!value) return "";
  return Number.isNaN(new Date(value).getTime())
    ? value
    : formatEasternDateTime(value);
}

// Delist (create) and manage (edit reason / restore) share one dialog.
type DelistDialogState = {
  mode: "delist" | "edit";
  rowId: string;
  leadId: string;
  leadLabel: string;
  reason: string;
  /** "Nov 13, 12:42 PM ET by Mostakim Billah" — edit mode only. */
  delistedInfo: string;
};

const cellInputClass =
  "h-8 min-w-[8rem] w-full rounded-lg border border-transparent bg-transparent px-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 hover:bg-slate-50 focus:border-slate-200 focus:bg-white focus:text-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:bg-slate-800/70 dark:focus:border-slate-700 dark:focus:bg-slate-900 dark:focus:text-slate-100";

const actionButtonClass =
  "inline-flex h-8 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition cursor-pointer";

const readTextClass =
  "block min-h-8 px-2.5 py-1.5 text-sm text-slate-700 dark:text-slate-100";

const cellSelectClass =
  "h-8 min-w-[8rem] rounded-lg border-transparent bg-transparent px-2 py-1 text-sm shadow-none hover:bg-slate-50 focus:outline-none focus:ring-0 dark:border-transparent dark:bg-transparent dark:hover:bg-slate-800/70";

// Lead labels are "<EXCHANGE>:<SYMBOL> - <Full Name>" — the default 8rem
// trigger truncates everything past the exchange. Give it room.
const leadSelectClass =
  "h-8 min-w-[18rem] rounded-lg border-transparent bg-transparent px-2 py-1 text-sm shadow-none hover:bg-slate-50 focus:outline-none focus:ring-0 dark:border-transparent dark:bg-transparent dark:hover:bg-slate-800/70";

const cellSelectOptionsClass =
  "z-[300] max-h-72 rounded-xl border-slate-200 p-1 shadow-xl dark:border-slate-700 dark:bg-slate-950";

const cellDatePickerClass =
  "min-w-[9rem] rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm shadow-none dark:border-slate-700 dark:bg-slate-900";

// The Select panel inherits the trigger width via --button-width. Override
// it so the lead dropdown shows the full label even on narrow trigger states.
const leadSelectOptionsClass =
  "z-[300] !w-[26rem] max-w-[90vw] max-h-72 rounded-xl border-slate-200 p-1 shadow-xl dark:border-slate-700 dark:bg-slate-950";

// Typing shouldn't cost a Tokyo round-trip per character. Long enough to
// coalesce a burst, short enough that a colleague sees the note within a
// poll or two.
const TEXT_SAVE_DEBOUNCE_MS = 500;

function ReadText({
  value,
  placeholder = "-",
}: {
  value: string;
  placeholder?: string;
}) {
  if (!value.trim()) {
    return (
      <span
        className={clsx(readTextClass, "text-slate-400 dark:text-slate-500")}
      >
        {placeholder}
      </span>
    );
  }

  return <span className={readTextClass}>{value}</span>;
}

// Each result option belongs to one of four buckets — every option in the
// same bucket shares a colour so the History/Update tables read at a glance.
//
//   positive  → green   (sale-side wins)
//   callback  → amber   (will revisit, not closed yet)
//   negative  → rose    (dead-end outcomes)
//   admin     → indigo  (Force / Block — operator overrides, not call results)
const RESULT_CATEGORY: Record<
  string,
  "positive" | "callback" | "negative" | "admin"
> = {
  Interested: "positive",
  "Contract Closed": "positive",

  "Call Lead Back": "callback",
  "Needs More Time": "callback",
  "No Answer": "callback",
  "Left Message": "callback",

  "Bad Number": "negative",
  "Wrong Number": "negative",
  "Not Interested": "negative",
  DNC: "negative",

  "Force Fix": "admin",
  "Force General": "admin",
  "Force Void": "admin",
  "Block Email To": "admin",
  Delisted: "admin",
};

// Pre-unification spellings, so a stored value still resolves to its colour.
// Keyed on the lower-cased form, so plain casing differences need no entry.
const LEGACY_RESULT_LABELS: Record<string, string> = {
  "call back lead": "Call Lead Back",
  "needs more time": "Needs More Time",
  "no answer": "No Answer",
  "left message": "Left Message",
  "bad number": "Bad Number",
  "wrong number": "Wrong Number",
  "not interested": "Not Interested",
  "block email to": "Block Email To",
  interested: "Interested",
  "contract closed": "Contract Closed",
  "force fix": "Force Fix",
  "force general": "Force General",
  "force void": "Force Void",
  delisted: "Delisted",
  dnc: "DNC",
};

const ADMIN_BADGE_CLASS =
  "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800";

function ResultBadge({ value }: { value: string }) {
  if (!value.trim()) {
    return <Badge className="text-slate-400 dark:text-slate-500">Select</Badge>;
  }

  // Looked up case-insensitively so rows logged before the vocabularies were
  // unified ("no answer", "Call back Lead") still get their colour instead of
  // falling through to grey.
  const category =
    RESULT_CATEGORY[value] ?? RESULT_CATEGORY[LEGACY_RESULT_LABELS[value.trim().toLowerCase()] ?? ""];

  if (category === "positive") return <Badge variant="success">{value}</Badge>;
  if (category === "callback") return <Badge variant="warning">{value}</Badge>;
  if (category === "negative") return <Badge variant="error">{value}</Badge>;
  if (category === "admin")
    return <Badge className={ADMIN_BADGE_CLASS}>{value}</Badge>;

  return <Badge>{value}</Badge>;
}

// A logged row is still being applied by the worker, so its lead types are
// genuinely not decided yet. Say so rather than showing three blanks.
function LeadTypeCell({
  value,
  pending,
}: {
  value: string;
  pending: boolean;
}) {
  if (pending && !value.trim()) {
    return (
      <span className="px-2.5 text-sm text-slate-400 dark:text-slate-500">
        Applying…
      </span>
    );
  }
  if (!value.trim()) {
    return (
      <span className="px-2.5 text-sm text-slate-400 dark:text-slate-500">
        —
      </span>
    );
  }
  return <TypeBadge value={value} kind="lead" />;
}

function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export function Level2Update() {
  const board = useLevel2Board();

  // Rows that have a lead but not yet a campaign (or neither). They cannot be
  // stored: level_2_requests requires both. They live here until the second
  // field is picked, then become a shared draft.
  const [localRows, setLocalRows] = useState<Level2UpdateRow[]>([]);
  const localCounter = useRef(0);
  // Latest local rows, readable from async code. promoteToDraft awaits network
  // calls, and the user keeps editing the row during them.
  const localRowsRef = useRef(localRows);
  useEffect(() => {
    localRowsRef.current = localRows;
  }, [localRows]);

  // Edits typed or picked but not yet confirmed by the server, keyed by row
  // id. Rendered on top of the board so a poll landing mid-edit cannot blank
  // the field being worked on.
  const [pendingEdits, setPendingEdits] = useState<
    Record<string, Partial<Level2UpdateRow>>
  >({});

  // Local row id -> the shared draft it is being moved onto. While both exist,
  // the board copy is hidden so the row is shown once, not twice.
  const [promotedDrafts, setPromotedDrafts] = useState<Record<string, string>>(
    {},
  );
  // Drafts this session has just created, newest first. They stay at the top
  // of the board until a refresh, whatever order the server returns.
  const [newestDraftIds, setNewestDraftIds] = useState<string[]>([]);

  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  // Delisted is company-wide and leaves the calling stream entirely, so it is
  // the one result that asks before it is logged.
  const [delistConfirmRowId, setDelistConfirmRowId] = useState<string | null>(
    null,
  );

  // The Delisted column's dialogs.
  const [delistDialog, setDelistDialog] = useState<DelistDialogState | null>(
    null,
  );
  const [restoreRowId, setRestoreRowId] = useState<string | null>(null);
  const delistCompany = useDelistCompany();
  const updateDelistingReason = useUpdateDelistingReason();
  const restoreCompany = useRestoreCompany();

  const createDraft = useCreateLevel2Draft();
  const patchDraft = usePatchLevel2Draft();
  const deleteDraft = useDeleteLevel2Draft();
  const logResult = useLogLevel2Result();
  const revertResult = useRevertLevel2Result();

  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => {
    const timers = saveTimers.current;
    return () => {
      for (const timer of Object.values(timers)) clearTimeout(timer);
    };
  }, []);

  const serverRows = useMemo(
    () => (board.data ?? []).map(boardRowToUpdateRow),
    [board.data],
  );

  // Local rows first: the board is newest-first and the Add Lead button sits
  // at the top, so a row being started stays under the cursor.
  //
  // A local row that has just been moved onto a shared draft stays on screen
  // until its last values are saved. The draft already shows on the board by
  // then, so hide that copy: the row must appear once, not twice.
  const hiddenDraftIds = useMemo(
    () =>
      new Set(
        Object.entries(promotedDrafts)
          .filter(([localId]) => localRows.some((row) => row.id === localId))
          .map(([, draftId]) => draftId),
      ),
    [localRows, promotedDrafts],
  );
  const orderedServerRows = useMemo(() => {
    const rank = new Map(newestDraftIds.map((id, index) => [id, index]));
    const rankOf = (id: string) => rank.get(id) ?? Number.POSITIVE_INFINITY;
    // Stable sort: rows not created this session keep the server's order.
    return [...serverRows].sort((a, b) => {
      const ra = rankOf(a.id);
      const rb = rankOf(b.id);
      if (ra === rb) return 0;
      return ra < rb ? -1 : 1;
    });
  }, [serverRows, newestDraftIds]);
  const rows = useMemo(
    () =>
      [
        ...localRows,
        ...orderedServerRows.filter((row) => !hiddenDraftIds.has(row.id)),
      ].map((row) => {
        const pending = pendingEdits[row.id];
        return pending ? { ...row, ...pending } : row;
      }),
    [localRows, orderedServerRows, pendingEdits, hiddenDraftIds],
  );

  const extraLeadOptions = useMemo(
    () =>
      rows
        .filter((row) => row.lead && row.lead_label)
        .map((row) => ({ value: row.lead, label: row.lead_label }))
        .filter(
          (option, index, all) =>
            all.findIndex((item) => item.value === option.value) === index,
        ),
    [rows],
  );
  const leadSelectSource = useLeadSelectSource(extraLeadOptions);
  // One agents query per brand — each result is cached for 5 minutes, so even
  // with three hooks the network footprint is tiny. Per-row agent options are
  // derived from whichever brand the row's campaign points at, so picking
  // Benton can never surface an SVG-only agent.
  const svgAgents = useUsers("svg");
  const rm95Agents = useUsers("95rm");
  const bentonAgents = useUsers("benton");
  const extraBrands = useExtraBrands();
  const extraAgents = useExtraBrandAgents(
    extraBrands.map((brand) => brand.code),
  );
  const campaignOptions = useMemo(
    () => buildLevel2CampaignOptions(extraBrands),
    [extraBrands],
  );

  const getLeadLabel = (leadId: string) =>
    leadSelectSource.options.find((option) => String(option.value) === leadId)
      ?.label ??
    rows.find((row) => row.lead === leadId)?.lead_label ??
    "";

  const getAgentOptions = (campaign: BRAND | "") => {
    if (campaign === "SVG") {
      return (svgAgents.data ?? []).map((a) => ({ value: a.name, label: a.name }));
    }
    if (campaign === "95RM") {
      return (rm95Agents.data ?? []).map((a) => ({ value: a.name, label: a.name }));
    }
    if (campaign === "BENTON") {
      return (bentonAgents.data ?? []).map((a) => ({
        value: a.name,
        label: a.name,
      }));
    }
    const code = brandCodeFor(campaign);
    return code ? (extraAgents[code]?.options ?? []) : [];
  };

  const isAgentsLoadingFor = (campaign: BRAND | "") => {
    if (campaign === "SVG") return svgAgents.isLoading;
    if (campaign === "95RM") return rm95Agents.isLoading;
    if (campaign === "BENTON") return bentonAgents.isLoading;
    const code = brandCodeFor(campaign);
    return code ? (extraAgents[code]?.isLoading ?? false) : false;
  };

  const findRow = (rowId: string) => rows.find((row) => row.id === rowId);

  const stageEdit = (rowId: string, patch: Partial<Level2UpdateRow>) => {
    setPendingEdits((current) => ({
      ...current,
      [rowId]: { ...current[rowId], ...patch },
    }));
  };

  const clearEdit = (rowId: string, keys: (keyof Level2UpdateRow)[]) => {
    setPendingEdits((current) => {
      const existing = current[rowId];
      if (!existing) return current;
      const next = { ...existing };
      for (const key of keys) delete next[key];
      if (Object.keys(next).length === 0) {
        const { [rowId]: _dropped, ...rest } = current;
        return rest;
      }
      return { ...current, [rowId]: next };
    });
  };

  const patchLocal = (rowId: string, patch: Partial<Level2UpdateRow>) => {
    setLocalRows((current) =>
      current.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
    );
  };

  /**
   * Promote a local row to a shared draft, once it has both a lead and a
   * campaign. Any values already typed into it are saved straight after, so
   * nothing entered before the promotion is lost.
   */
  const promoteToDraft = async (row: Level2UpdateRow, next: Level2UpdateRow) => {
    const brand = brandCodeFor(next.campaign);
    if (!next.lead || !brand) return;

    // Read the row as it is now, not as it was when the campaign was picked:
    // the agent and result are often picked while the draft is being created.
    const currentValues = (): Level2DraftPatch => {
      const source =
        localRowsRef.current.find((item) => item.id === row.id) ?? next;
      const values: Level2DraftPatch = {};
      if (source.level_2_agent) values.level2AgentName = source.level_2_agent;
      if (source.level_2_result_update)
        values.resultUpdate = source.level_2_result_update;
      if (source.updated_notes) values.updatedNotes = source.updated_notes;
      if (source.call_back_date) values.callBackDate = source.call_back_date;
      return values;
    };

    // What has been sent to the draft so far, per field ("" = cleared).
    const saved: Record<string, string> = {};
    // Saves whatever on the local row differs from what was last sent.
    // Returns false when there was nothing new to send.
    const sendUnsaved = async (draftId: string): Promise<boolean> => {
      const changed = diffDraftPatch(
        saved,
        currentValues() as Record<string, string | undefined>,
      );
      if (Object.keys(changed).length === 0) return false;
      await patchDraft.mutateAsync({
        id: draftId,
        patch: changed as Level2DraftPatch,
      });
      Object.assign(saved, changed);
      return true;
    };

    // Moves the local row's values onto a shared draft and removes the local
    // row. Used for the new draft and for an existing one (the 409 path).
    const attachTo = async (draftId: string) => {
      // From here on the board copy of this draft is hidden in favour of the
      // local row, which still holds the values being saved.
      setPromotedDrafts((current) => ({ ...current, [row.id]: draftId }));
      setNewestDraftIds((current) => [
        draftId,
        ...current.filter((id) => id !== draftId),
      ]);
      await sendUnsaved(draftId);

      // Wait for the board to actually contain the row before dropping the
      // local one. Removing it first would blank the line the agent is
      // looking at until the next fetch landed.
      await board.refetch();

      // Values picked while the saves were in flight exist only on the local
      // row. Keep saving until none are left. The loop ends with no await
      // between its last check and the removal below, so nothing can slip in.
      while (await sendUnsaved(draftId)) {
        // keep going
      }

      // Removing the local row and un-hiding the board copy happen in one
      // update, so the row is never missing from the screen in between.
      setLocalRows((current) => current.filter((item) => item.id !== row.id));
      setPromotedDrafts((current) => omitKey(current, row.id));
      setEditingRowId((current) => (current === row.id ? draftId : current));
    };

    try {
      const created = await createDraft.mutateAsync({
        leadId: next.lead,
        brand,
      });
      await attachTo(created.id);
    } catch (err) {
      // The lead already has an open draft for this campaign (someone added
      // it first). Rather than leave the typed values on a local row that can
      // never be saved, move them onto that existing draft.
      if ((err as { status?: number })?.status === 409) {
        const fresh = await board.refetch();
        // The board stores the campaign as a brand code ("svg"), the same as
        // the `brand` used for the create call.
        const existing = (fresh.data ?? []).find(
          (item) =>
            item.status === "draft" &&
            item.leadId === next.lead &&
            item.campaign === brand,
        );
        if (existing) {
          try {
            await attachTo(existing.id);
            showInfoToast(
              "This lead is already on the board for that campaign. Your entries were added to that row.",
            );
            return;
          } catch (attachErr) {
            setPromotedDrafts((current) => omitKey(current, row.id));
            showErrorToast(attachErr);
            return;
          }
        }
      }
      setPromotedDrafts((current) => omitKey(current, row.id));
      showErrorToast(err);
    }
  };

  /** Save a field of a shared draft, keeping the typed value on screen. */
  const saveField = (
    rowId: string,
    serverId: string,
    patch: Level2DraftPatch,
    keys: (keyof Level2UpdateRow)[],
  ) => {
    patchDraft
      .mutateAsync({ id: serverId, patch })
      .then(() => clearEdit(rowId, keys))
      .catch((err) => {
        // Put the stored value back on screen; the overlay was a guess that
        // the save would land, and it did not.
        clearEdit(rowId, keys);
        showErrorToast(err);
        void board.refetch();
      });
  };

  const saveFieldDebounced = (
    rowId: string,
    serverId: string,
    field: keyof Level2UpdateRow,
    patch: Level2DraftPatch,
  ) => {
    const timerKey = `${rowId}:${String(field)}`;
    clearTimeout(saveTimers.current[timerKey]);
    saveTimers.current[timerKey] = setTimeout(() => {
      delete saveTimers.current[timerKey];
      saveField(rowId, serverId, patch, [field]);
    }, TEXT_SAVE_DEBOUNCE_MS);
  };

  const handleAddLead = () => {
    localCounter.current += 1;
    const newRow = createEmptyLevel2UpdateRow(localCounter.current);
    setLocalRows((current) => [newRow, ...current]);
    setEditingRowId(newRow.id);
  };

  const handleLeadChange = async (rowId: string, leadId: string) => {
    const row = findRow(rowId);
    if (!row) return;

    const label = getLeadLabel(leadId);

    // A shared draft is pinned to its lead: changing which person the row is
    // about would rewrite a row a colleague may already be filling in. Discard
    // and start again instead.
    if (row.serverId) {
      showErrorToast({
        message:
          "This row is already shared. Delete it and add the lead again to change who it is for.",
      });
      return;
    }

    const next = { ...row, lead: leadId, lead_label: label };
    patchLocal(rowId, { lead: leadId, lead_label: label });
    if (leadId && next.campaign) await promoteToDraft(row, next);
  };

  const handleCampaignChange = async (
    rowId: string,
    nextCampaign: BRAND | "",
  ) => {
    const row = findRow(rowId);
    if (!row) return;

    // Resetting level_2_agent prevents a stale SVG agent name from sticking
    // around when the user switches the row to Benton — that would fail at
    // log time with "User not found" because the resolver only matches the
    // agent name, not the brand. Better to clear it and force a re-pick.
    if (row.serverId) {
      stageEdit(rowId, { campaign: nextCampaign, level_2_agent: "" });
      const brand = brandCodeFor(nextCampaign);
      if (brand) {
        saveField(rowId, row.serverId, { brand }, ["campaign", "level_2_agent"]);
      }
      return;
    }

    const next = { ...row, campaign: nextCampaign, level_2_agent: "" };
    patchLocal(rowId, { campaign: nextCampaign, level_2_agent: "" });
    if (row.lead && nextCampaign) await promoteToDraft(row, next);
  };

  const handleAgentChange = (rowId: string, name: string) => {
    const row = findRow(rowId);
    if (!row) return;
    if (!row.serverId) {
      patchLocal(rowId, { level_2_agent: name });
      return;
    }
    stageEdit(rowId, { level_2_agent: name });
    saveField(rowId, row.serverId, { level2AgentName: name }, ["level_2_agent"]);
  };

  const handleResultChange = (rowId: string, value: string) => {
    const row = findRow(rowId);
    if (!row) return;
    if (!row.serverId) {
      patchLocal(rowId, { level_2_result_update: value });
      return;
    }
    stageEdit(rowId, { level_2_result_update: value });
    saveField(rowId, row.serverId, { resultUpdate: value }, [
      "level_2_result_update",
    ]);
  };

  const handleNotesChange = (rowId: string, value: string) => {
    const row = findRow(rowId);
    if (!row) return;
    if (!row.serverId) {
      patchLocal(rowId, { updated_notes: value });
      return;
    }
    stageEdit(rowId, { updated_notes: value });
    saveFieldDebounced(rowId, row.serverId, "updated_notes", {
      updatedNotes: value,
    });
  };

  const handleCallBackChange = (rowId: string, value: string) => {
    const row = findRow(rowId);
    if (!row) return;
    if (!row.serverId) {
      patchLocal(rowId, { call_back_date: value });
      return;
    }
    stageEdit(rowId, { call_back_date: value });
    saveField(rowId, row.serverId, { callBackDate: value }, ["call_back_date"]);
  };

  const handleDelete = async (rowId: string) => {
    const row = findRow(rowId);
    if (!row) return;

    // Never stored — just drop it.
    if (!row.serverId) {
      setLocalRows((current) => current.filter((item) => item.id !== rowId));
      setEditingRowId((current) => (current === rowId ? null : current));
      return;
    }

    setBusyRowId(rowId);
    try {
      if (isLoggedRow(row)) {
        // Already applied to the lead, so removing it means undoing it.
        const result = await revertResult.mutateAsync(row.serverId);
        showSuccessToast(buildRevertMessage(result));
      } else {
        await deleteDraft.mutateAsync(row.serverId);
      }
      setEditingRowId((current) => (current === rowId ? null : current));
    } catch (err) {
      showErrorToast(err);
    } finally {
      setBusyRowId(null);
      void board.refetch();
    }
  };

  const handleLogResult = async (rowId: string, confirmed = false) => {
    const row = findRow(rowId);
    if (!row) return;

    if (!row.lead) {
      showErrorToast({ message: "Pick a lead before logging the result." });
      return;
    }
    const brand = brandCodeFor(row.campaign);
    if (!brand) {
      showErrorToast({ message: "Pick a campaign before logging the result." });
      return;
    }
    if (!row.level_2_result_update) {
      showErrorToast({ message: "Pick a Level 2 result before logging." });
      return;
    }
    if (!row.serverId) {
      showErrorToast({
        message: "This row is still being created. Try again in a moment.",
      });
      return;
    }

    const callbackError = getCallBackDateError(row.call_back_date, "");
    if (callbackError) {
      showErrorToast({ message: callbackError });
      return;
    }

    if (row.level_2_result_update === "Delisted" && !confirmed) {
      setDelistConfirmRowId(rowId);
      return;
    }

    // A debounced note may still be waiting. Flush it, or the submitted row
    // silently loses the last thing typed into it.
    const notesTimer = saveTimers.current[`${rowId}:updated_notes`];
    if (notesTimer) {
      clearTimeout(notesTimer);
      delete saveTimers.current[`${rowId}:updated_notes`];
    }

    setBusyRowId(rowId);
    try {
      const submitted = await logResult.mutateAsync({
        // The draft row itself becomes the request — promoted in place rather
        // than copied, so the board never shows it twice.
        draftId: row.serverId,
        leadId: row.lead,
        brand,
        level2AgentName: row.level_2_agent || null,
        resultUpdate: row.level_2_result_update,
        updatedNotes: row.updated_notes,
        callBackDate: row.call_back_date,
      });

      // The worker usually finishes in a second or two, and the board's own
      // poll is ten. Watch the cheap status endpoint instead so the lead-type
      // columns fill in as soon as they are decided rather than at the next
      // tick. Not awaited — the row is already logged and the agent should be
      // free to move on.
      void waitForLevel2Result(submitted.id).then(() => board.refetch());
      clearEdit(rowId, [
        "campaign",
        "level_2_agent",
        "level_2_result_update",
        "updated_notes",
        "call_back_date",
      ]);
      setEditingRowId((current) => (current === rowId ? null : current));
      showSuccessToast("Level 2 result logged.");
    } catch (err) {
      showErrorToast(err);
    } finally {
      setBusyRowId(null);
      void board.refetch();
    }
  };

  const openDelistDialog = (row: Level2UpdateRow, mode: "delist" | "edit") => {
    if (!row.lead) return;
    setDelistDialog({
      mode,
      rowId: row.id,
      leadId: row.lead,
      leadLabel: row.lead_label,
      reason: mode === "edit" ? row.delisted_reason : row.updated_notes,
      delistedInfo: [
        formatDelistedAt(row.delisted_at),
        row.delisted_by && `by ${row.delisted_by}`,
      ]
        .filter(Boolean)
        .join(" "),
    });
  };

  const handleDelistDialogSave = async () => {
    if (!delistDialog) return;
    if (delistCompany.isPending || updateDelistingReason.isPending) return;
    const reason = delistDialog.reason.trim() || null;
    try {
      if (delistDialog.mode === "delist") {
        const result = await delistCompany.mutateAsync({
          leadId: delistDialog.leadId,
          reason,
        });
        showSuccessToast(
          `Company delisted — ${result.leadsAffected} lead${
            result.leadsAffected === 1 ? "" : "s"
          } removed from the calling stream.`,
        );
      } else {
        await updateDelistingReason.mutateAsync({
          leadId: delistDialog.leadId,
          reason,
        });
        showSuccessToast("Delisting reason updated.");
      }
      setDelistDialog(null);
    } catch (err) {
      showErrorToast(err);
    }
  };

  const handleRestore = async () => {
    const row = findRow(restoreRowId ?? "");
    if (!row?.lead || restoreCompany.isPending) return;
    try {
      const result = await restoreCompany.mutateAsync(row.lead);
      showSuccessToast(
        `Company restored — ${result.leadsRestored} lead${
          result.leadsRestored === 1 ? "" : "s"
        } back to their previous lead type.`,
      );
      setRestoreRowId(null);
    } catch (err) {
      showErrorToast(err);
    }
  };

  const isEditingRow = (row: Level2UpdateRow) =>
    editingRowId === row.id && !isLoggedRow(row);

  const columns: Column<Level2UpdateRow>[] = [
    {
      title: "Lead",
      key: "lead",
      getValue: (row) => row.lead_label || row.lead,
      render: (row) =>
        isEditingRow(row) && !row.serverId ? (
          <div onClick={(event) => event.stopPropagation()}>
            <Select
              value={row.lead}
              options={leadSelectSource.options}
              placeholder={
                leadSelectSource.isLoading &&
                leadSelectSource.options.length === 0
                  ? "Loading leads..."
                  : "Select lead"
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
              onChange={(nextValue) =>
                handleLeadChange(row.id, String(nextValue))
              }
              className={leadSelectClass}
              optionsClassName={leadSelectOptionsClass}
            />
          </div>
        ) : (
          <ReadText value={row.lead_label} />
        ),
    },
    {
      title: "Campaign",
      key: "campaign",
      render: (row) =>
        isEditingRow(row) ? (
          <div onClick={(event) => event.stopPropagation()}>
            <Select
              value={row.campaign}
              options={campaignOptions}
              placeholder="Select campaign"
              searchable
              searchPlaceholder="Search campaign"
              onChange={(nextValue) =>
                handleCampaignChange(row.id, String(nextValue) as BRAND | "")
              }
              className={cellSelectClass}
              optionsClassName={cellSelectOptionsClass}
            />
          </div>
        ) : (
          <CampaignBadge
            value={
              extraBrands.find(
                (brand) => brand.code.toUpperCase() === row.campaign,
              )?.displayName ?? row.campaign
            }
          />
        ),
    },
    {
      title: "level 2 agent",
      key: "level_2_agent",
      render: (row) => {
        if (!isEditingRow(row)) {
          return <ReadText value={row.level_2_agent} />;
        }
        const agentOptions = getAgentOptions(row.campaign);
        const placeholder = !row.campaign
          ? "Pick a campaign first"
          : isAgentsLoadingFor(row.campaign)
            ? "Loading agents..."
            : "Select agent";
        return (
          <div onClick={(event) => event.stopPropagation()}>
            <Select
              value={row.level_2_agent}
              options={agentOptions}
              placeholder={placeholder}
              searchable
              searchPlaceholder="Search agent"
              disabled={!row.campaign}
              onChange={(nextValue) =>
                handleAgentChange(row.id, String(nextValue))
              }
              className={cellSelectClass}
              optionsClassName={cellSelectOptionsClass}
            />
          </div>
        );
      },
    },
    {
      title: "Level 2 result update",
      key: "level_2_result_update",
      render: (row) =>
        isEditingRow(row) ? (
          <div onClick={(event) => event.stopPropagation()}>
            <Select
              value={row.level_2_result_update}
              options={level2ResultUpdateOptions}
              placeholder="Select result"
              searchable
              searchPlaceholder="Search result"
              onChange={(nextValue) =>
                handleResultChange(row.id, String(nextValue))
              }
              className={cellSelectClass}
              optionsClassName={cellSelectOptionsClass}
            />
          </div>
        ) : (
          <ResultBadge value={row.level_2_result_update} />
        ),
    },
    {
      title: "Updated Notes",
      key: "updated_notes",
      render: (row) =>
        isEditingRow(row) ? (
          <input
            type="text"
            value={row.updated_notes}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => handleNotesChange(row.id, event.target.value)}
            className={cellInputClass}
            placeholder="Updated notes"
          />
        ) : (
          <ReadText value={row.updated_notes} />
        ),
    },
    {
      title: "Call back Date",
      key: "call_back_date",
      type: "date",
      render: (row) =>
        isEditingRow(row) ? (
          <div onClick={(event) => event.stopPropagation()}>
            <DatePickerField
              value={row.call_back_date}
              onChange={(value) => handleCallBackChange(row.id, value)}
              className={cellDatePickerClass}
              placeholder="Pick a date"
              minDate={getMinCallBackDate("")}
            />
          </div>
        ) : (
          <ReadText value={row.call_back_date} />
        ),
    },
    {
      // Read-only. This used to render a date picker, but created_date is not
      // part of the POST body — and could not be, since the API rejects
      // unknown fields — so editing it changed nothing.
      title: "Created date",
      key: "created_date",
      type: "date",
      render: (row) => <ReadText value={row.created_date} />,
    },
    {
      title: "Added by",
      key: "submitted_by",
      render: (row) => <ReadText value={row.submitted_by} placeholder="You" />,
    },
    {
      title: "Lead Type SVG",
      key: "lead_type_sidago",
      render: (row) => (
        <LeadTypeCell value={row.lead_type_sidago} pending={isPendingRow(row)} />
      ),
    },
    {
      // Read-only. Set on the Agent Calls page, per brand.
      title: "Follow-up Date SVG",
      key: "follow_up_date_svg",
      type: "date",
      render: (row) => <ReadText value={row.follow_up_date_svg} />,
    },
    {
      title: "Lead Type Benton",
      key: "lead_type_benton",
      render: (row) => (
        <LeadTypeCell value={row.lead_type_benton} pending={isPendingRow(row)} />
      ),
    },
    {
      title: "Follow-up Date Benton",
      key: "follow_up_date_benton",
      type: "date",
      render: (row) => <ReadText value={row.follow_up_date_benton} />,
    },
    {
      title: "Lead Type 95 RM",
      key: "lead_type_95rm",
      render: (row) => (
        <LeadTypeCell value={row.lead_type_95rm} pending={isPendingRow(row)} />
      ),
    },
    {
      title: "Follow-up Date 95 RM",
      key: "follow_up_date_95rm",
      type: "date",
      render: (row) => <ReadText value={row.follow_up_date_95rm} />,
    },
    // Each extra brand: its lead type, then its follow-up date.
    ...extraBrands.flatMap(
      (brand): Column<Level2UpdateRow>[] => [
        {
          title: `Lead Type ${brand.displayName}`,
          key: `extra-${brand.code}-leadType`,
          filterable: false,
          sortable: false,
          groupable: false,
          render: (row) => (
            <LeadTypeCell
              value={row.extra_lead_types?.[brand.code] ?? ""}
              pending={isPendingRow(row)}
            />
          ),
        },
        {
          title: `Follow-up Date ${brand.displayName}`,
          key: `extra-${brand.code}-followUpDate`,
          type: "date",
          filterable: false,
          sortable: false,
          groupable: false,
          render: (row) => (
            <ReadText value={row.extra_follow_up_dates?.[brand.code] ?? ""} />
          ),
        },
      ],
    ),
    {
      // Company-wide and live: every row for a delisted company shows it,
      // including rows logged earlier today.
      title: "Delisted",
      key: "company_delisted",
      type: "select",
      // Status icon (+ Edit reason and Restore when delisted). Details live in
      // the tooltip and dialog, so the column stays narrow on every screen.
      width: 140,
      minWidth: 120,
      options: [
        { label: "Delisted", value: "Delisted" },
        { label: "Active", value: "Active" },
      ],
      getValue: (row) =>
        !row.serverId ? "" : row.company_delisted ? "Delisted" : "Active",
      render: (row) => {
        if (!row.serverId) {
          return (
            <span className="px-2.5 text-sm text-slate-400 dark:text-slate-500">
              —
            </span>
          );
        }

        const delisted = row.company_delisted;
        const tooltip = delisted
          ? [
              `Delisted ${formatDelistedAt(row.delisted_at)}`.trim(),
              row.delisted_by && `by ${row.delisted_by}`,
              row.delisted_reason && `Reason: ${row.delisted_reason}`,
              "Click to edit the reason or restore",
            ]
              .filter(Boolean)
              .join("\n")
          : "Active. Click to delist this company";

        const statusIcon = (
          <button
            type="button"
            title={tooltip}
            aria-label={
              delisted
                ? `Company delisted. Manage delisting for ${row.lead_label || "this lead"}`
                : `Company active. Delist the company of ${row.lead_label || "this lead"}`
            }
            onClick={(event) => {
              event.stopPropagation();
              openDelistDialog(row, delisted ? "edit" : "delist");
            }}
            className={clsx(
              "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900",
              delisted
                ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 focus-visible:ring-rose-400 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
                : "border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 focus-visible:ring-emerald-400 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60",
            )}
          >
            {delisted ? <Ban size={16} /> : <CircleCheck size={16} />}
          </button>
        );

        if (!delisted) return statusIcon;

        // Delisted: the status icon plus one-click Edit reason and Restore.
        return (
          <div className="flex items-center gap-1.5">
            {statusIcon}
            <button
              type="button"
              title="Edit reason"
              aria-label="Edit delisting reason"
              onClick={(event) => {
                event.stopPropagation();
                openDelistDialog(row, "edit");
              }}
              className={clsx(
                delistIconButtonClass,
                "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 focus-visible:ring-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100",
              )}
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              title="Restore company"
              aria-label="Restore company"
              onClick={(event) => {
                event.stopPropagation();
                setRestoreRowId(row.id);
              }}
              className={clsx(
                delistIconButtonClass,
                "border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 focus-visible:ring-emerald-400 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60",
              )}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        );
      },
    },
    {
      title: "Log Result",
      key: "log_result",
      render: (row) => {
        const logged = isLoggedRow(row);
        // Per row, not per grid. A single shared `isPending` disabled every
        // row's button while any one of them was in flight.
        const isBusy = busyRowId === row.id;
        return (
          <button
            type="button"
            disabled={logged || isBusy || !row.serverId}
            onClick={(event) => {
              event.stopPropagation();
              handleLogResult(row.id);
            }}
            className={clsx(
              actionButtonClass,
              "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300",
              (logged || isBusy || !row.serverId) &&
                "opacity-50 cursor-not-allowed",
            )}
          >
            <FileText size={16} />
            {logged ? "Logged" : isBusy ? "Logging..." : "Log Result"}
          </button>
        );
      },
    },
    {
      title: "Delete",
      key: "delete",
      render: (row) => {
        const isBusy = busyRowId === row.id;
        const logged = isLoggedRow(row);
        return (
          <button
            type="button"
            disabled={isBusy}
            onClick={(event) => {
              event.stopPropagation();
              handleDelete(row.id);
            }}
            className={clsx(
              actionButtonClass,
              "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300",
              isBusy && "opacity-50 cursor-not-allowed",
            )}
            aria-label={`${logged ? "Revert" : "Delete"} ${row.lead_label || "row"}`}
          >
            <Trash2 size={16} />
            {isBusy ? "Working..." : logged ? "Revert" : "Delete"}
          </button>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 px-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Level 2 Update
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Shared across everyone — open rows and today's logged results.
          </p>
        </div>

        <Button
          onClick={handleAddLead}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 cursor-pointer"
        >
          <Plus size={16} />
          Add Lead
        </Button>
      </div>

      <Table
        data={rows}
        columns={columns}
        isLoading={board.isLoading}
        title="Level 2 Update"
        description="Shared across everyone — open rows and today's logged results."
        showToolbarTitle={false}
        emptyText="Click Add Lead to start a new Level 2 update."
        onRowClick={(row) => setEditingRowId(row.id)}
      />

      <Confirmation
        open={delistConfirmRowId !== null}
        title="Delist this company?"
        description={`Delisted applies to every lead at the company of ${
          findRow(delistConfirmRowId ?? "")?.lead_label || "this lead"
        }, on every campaign, and removes them all from the calling stream. It can be undone with Restore in the Delisted column.`}
        confirmLabel="Delist Company"
        loadingLabel="Delisting..."
        loading={busyRowId !== null && busyRowId === delistConfirmRowId}
        onCancel={() => setDelistConfirmRowId(null)}
        onConfirm={() => {
          const rowId = delistConfirmRowId;
          setDelistConfirmRowId(null);
          if (rowId) void handleLogResult(rowId, true);
        }}
      />

      <Modal
        isOpen={delistDialog !== null}
        title={
          delistDialog?.mode === "edit"
            ? "Company delisted"
            : "Delist this company?"
        }
        description={
          delistDialog?.mode === "edit"
            ? `The company of ${delistDialog.leadLabel || "this lead"} was delisted${
                delistDialog.delistedInfo ? ` ${delistDialog.delistedInfo}` : ""
              }. The reason is shared by every lead there; Restore returns them all to the calling stream.`
            : `Every lead at the company of ${
                delistDialog?.leadLabel || "this lead"
              } moves to Delisted on every campaign and leaves the calling stream. Restore undoes it.`
        }
        onClose={() => setDelistDialog(null)}
        secondaryAction={
          delistDialog?.mode === "edit"
            ? {
                label: "Restore Company",
                variant: "secondary",
                onClick: () => {
                  const rowId = delistDialog.rowId;
                  setDelistDialog(null);
                  setRestoreRowId(rowId);
                },
              }
            : {
                label: "Cancel",
                variant: "secondary",
                onClick: () => setDelistDialog(null),
              }
        }
        primaryAction={{
          label:
            delistCompany.isPending || updateDelistingReason.isPending
              ? "Saving..."
              : delistDialog?.mode === "edit"
                ? "Save Reason"
                : "Delist Company",
          onClick: () => void handleDelistDialogSave(),
        }}
      >
        <Textarea
          label="Reason"
          rows={4}
          value={delistDialog?.reason ?? ""}
          placeholder="Why is this company delisted? (optional)"
          onChange={(event) =>
            setDelistDialog((current) =>
              current ? { ...current, reason: event.target.value } : current,
            )
          }
        />
      </Modal>

      <Confirmation
        open={restoreRowId !== null}
        title="Restore this company?"
        description={`Every lead at the company of ${
          findRow(restoreRowId ?? "")?.lead_label || "this lead"
        } goes back to the lead type it had before it was delisted, and returns to the calling stream.`}
        confirmLabel="Restore Company"
        loadingLabel="Restoring..."
        loading={restoreCompany.isPending}
        onCancel={() => setRestoreRowId(null)}
        onConfirm={() => void handleRestore()}
      />
    </div>
  );
}
