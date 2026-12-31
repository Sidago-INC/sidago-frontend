import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Info } from "lucide-react";
import { CardShell, EmptyState, Modal } from "@/components/ui";
import { CallNotesCard } from "./_components/CallNotesCard";
import { CallOutcomeCard } from "./_components/CallOutcomeCard";
import { CallsHeader } from "./_components/CallsHeader";
import { DatesCard } from "./_components/DatesCard";
import {
  CallBackScheduledNotice,
  type CallBackScheduledInfo,
} from "./_components/CallBackScheduledNotice";
import { HistoryCard } from "./_components/HistoryCard";
import { IdentityCard } from "./_components/IdentityCard";
import { OtherContactsCard } from "./_components/OtherContactsCard";
import { HeroCard } from "./_components/HeroCard";
import { PhoneCard } from "./_components/PhoneCard";
import { WorkToggleRow } from "./_components/WorkToggleRow";
import type { CallsFormState, CallsModalState } from "@/types";
import {
  getAgentKeyFromCookie,
  getCallBackDateError,
  getLeadCallBackDateError,
} from "./_lib/utils";
import { resolveAgentSlug, agentCallsApi } from "./_lib/agentCallsApi";
import type { QueueLead, LeadDetailResponse } from "./_lib/apiTypes";
import { QueuePriorityNotice } from "./_components/QueuePriorityNotice";
import { DialerBar } from "./_components/DialerBar";
import { DialerWaitingView } from "./_components/DialerWaitingView";
import { LiveCallCard } from "./_components/LiveCallCard";
import { HotLeadsPanel } from "./_components/HotLeadsPanel";
import { clickToCallLeads } from "./_lib/clickToCall";
import { SimulatorPanel } from "./_components/SimulatorPanel";
import { useDialer } from "./_lib/useDialer";
import { playChime } from "./_lib/chime";
import { callKey } from "./_lib/earlyCall";
import { useLeadPreload } from "./_lib/useLeadPreload";
import {
  QueueTimezoneFilter,
  type QueueTimezone,
} from "./_components/QueueTimezoneFilter";
import {
  formatCallsEntries,
  formatNotesEntries,
} from "@/features/agent-call-logs/_lib/format";
import { getHistoryEntries, sortNewestFirst } from "./_lib/history";
import {
  followUpForOutcome,
  notesAfterSave,
  notesToSubmit,
} from "./_lib/outcomePayload";
import {
  isRepeatOfSaved,
  requestIdFor,
  submitKey,
  type PendingSubmit,
  type SavedResult,
} from "./_lib/logResultGuard";
import {
  emptyForm,
  formAfterDetail,
  formForLead,
  formFromDetail,
  type FormSlot,
} from "./_lib/formState";
import { MessageSquare, NotebookText } from "lucide-react";
import { formatEasternDate } from "@/lib/est";

const QUEUE_REFETCH_MS = 90_000;

// Legacy key from the MightyCall dialer era. The dialer is gone; clear any
// value a mid-session browser is still holding so it cannot linger.
const LEGACY_PENDING_OUTCOME_KEY = "agent-calls:pending-outcome";

// A dialer call can connect a lead that is not in this agent's queue (another
// agent's lead on the same brand). Build the queue-shaped record from its detail.
function queueLeadFromDetail(d: LeadDetailResponse): QueueLead {
  return {
    leadId: d.lead.id,
    leadIdExternal: d.lead.leadIdExternal,
    fullName: d.lead.fullName,
    phone: d.lead.phone,
    phoneExtension: d.lead.phoneExtension,
    email: d.lead.email,
    role: d.lead.role,
    timezone: d.lead.timezone,
    contactType: d.lead.contactType,
    leadType: d.brandState.leadType,
    lastCalledDate: d.brandState.lastCalledDate,
    followUpDate: d.brandState.followUpDate,
    companyId: d.lead.companyId,
    companyName: d.company?.companyName ?? null,
    companySymbol: d.company?.companySymbol ?? null,
    notWorkAnymore: d.lead.notWorkAnymore,
    matchedBlock: 1,
    timezonePriority: "",
  };
}

function errMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message: string | string[] }).message;
    return Array.isArray(m) ? m.join(", ") : m;
  }
  return "An unexpected error occurred.";
}

/**
 * The Calls page. With `dialerPage` it is the Predictive Dialer page
 * (/dialer-calls): the same page plus the dialer bar. The agent goes back to
 * normal work by stopping the dialer and opening Calls.
 */
export function AgentCalls({ dialerPage = false }: { dialerPage?: boolean } = {}) {
  const [searchParams] = useSearchParams();
  const agentSlug = searchParams.get("agent") ?? resolveAgentSlug(getAgentKeyFromCookie());
  const [leads, setLeads] = useState<QueueLead[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [detail, setDetail] = useState<LeadDetailResponse | null>(null);
  // The form is stored together with the lead it belongs to, and is only read
  // while that lead is on screen. A previous lead's values can never show or be
  // submitted for the lead that is now selected.
  const [formSlot, setFormSlot] = useState<FormSlot | null>(null);
  const [modal, setModal] = useState<CallsModalState | null>(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [outcomeLoading, setOutcomeLoading] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [callBackDateError, setCallBackDateError] = useState<string>();
  // null = every timezone, in the normal priority order.
  const [timezone, setTimezone] = useState<QueueTimezone | null>(null);
  // The number the agent is about to dial. Starts as the one rotation picked
  // (detail.nextPhone) and can be switched on the phone card; the call result
  // is recorded against it.
  const [selectedPhoneId, setSelectedPhoneId] = useState<string | null>(null);
  const currentLeadIdRef = useRef<string | null>(null);
  // Set synchronously on click: two fast clicks land before React re-renders,
  // so the outcomeLoading state alone would let both through.
  const outcomeBusyRef = useRef(false);
  // The request id of the submission in flight (reused when it is retried) and
  // the result last saved on the lead still on screen (see logResultGuard.ts).
  const pendingSubmitRef = useRef<PendingSubmit | null>(null);
  const lastSavedRef = useRef<SavedResult | null>(null);
  // The queue is reloaded from several places (mount, the 90s refetch, after a
  // logged result). Only the newest request may update the screen, so a slow
  // older response can never put back a lead that has already been worked.
  const queueSeqRef = useRef(0);
  const outcomeSeqRef = useRef(0);
  // When the queue was last asked for, by anything. The 90s refetch skips its
  // turn when a logged result reloaded the queue moments ago: the list is
  // already fresh, and the queue is the slowest call on this page.
  const lastQueueFetchAtRef = useRef(0);
  // After a result is saved the queue reloads in the background; the outcome
  // card says so instead of leaving the agent wondering whether it worked.
  const [outcomeStatus, setOutcomeStatus] = useState<
    { text: string; busy: boolean } | null
  >(null);
  // The two dates a Call Lead Back booked. That lead leaves the queue until
  // the first date, so this notice is where the agent sees the schedule.
  const [callBackScheduled, setCallBackScheduled] =
    useState<CallBackScheduledInfo | null>(null);
  // The Call Back Date the agent picked on this screen, and for which lead.
  // It is saved when picked, so it must be remembered to still be sent with a
  // Call Lead Back (see followUpForOutcome).
  const pickedCallBackRef = useRef<{ leadId: string; date: string } | null>(
    null,
  );

  /** Fetch the queue and show it, keeping the lead on screen if it is still in it. */
  const reloadQueue = async (isCancelled: () => boolean = () => false) => {
    const seq = ++queueSeqRef.current;
    lastQueueFetchAtRef.current = Date.now();
    const res = await agentCallsApi.queue(agentSlug, timezone ?? undefined);
    if (isCancelled() || seq !== queueSeqRef.current) return;
    setLeads(res.data);
    const currentLeadId = currentLeadIdRef.current;
    setCurrentIndex((prev) => {
      if (currentLeadId) {
        const preservedIndex = res.data.findIndex(
          (lead) => lead.leadId === currentLeadId,
        );
        if (preservedIndex >= 0) return preservedIndex;
      }
      // The lead was worked off the queue: the one after it has moved up into
      // this slot, so staying on the same index shows the next lead.
      return Math.min(prev, Math.max(res.data.length - 1, 0));
    });
  };
  // Predictive dialing lives only on the Predictive Dialer page (/dialer-calls).
  // On the normal Calls page the hook stays switched off, so that page works
  // exactly as before.
  const dialer = useDialer(agentSlug, { enabled: dialerPage });
  // Set when the dialer connects a lead that is not in this agent's queue.
  const [dialerLead, setDialerLead] = useState<QueueLead | null>(null);

  // Queue: load on mount + refetch every 90s, and again when the filter changes
  useEffect(() => {
    let cancelled = false;
    const load = async (periodic: boolean) => {
      if (
        periodic &&
        Date.now() - lastQueueFetchAtRef.current < QUEUE_REFETCH_MS / 2
      ) {
        return;
      }
      try {
        await reloadQueue(() => cancelled);
      } catch {
        // Keep existing leads on refetch failure
      } finally {
        if (!cancelled) setQueueLoading(false);
      }
    };
    void load(false);
    const id = setInterval(() => void load(true), QUEUE_REFETCH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // reloadQueue only reads agentSlug/timezone, which are the deps here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentSlug, timezone]);

  const [hotOpen, setHotOpen] = useState(false);
  // Hot leads and callbacks due: never auto-dialled, so they get their own panel.
  const hotLeads = clickToCallLeads(leads, dialer.mode);
  // Dialer mode: once dialing starts, leads come to the agent. The manual list,
  // lead picker and Skip step aside so there is only one way of working at a time.
  const dialerMode = dialer.sessionOpen;

  // Screen pop: the moment a person answers, show that lead - and keep showing
  // it until the outcome is saved. The connected call makes its company "called
  // today", so the 90-second queue refresh drops the lead from the list mid-call;
  // the page therefore keeps its own copy of the lead (dialerLead) for the call.
  // The phone may open the call before the server knows it (earlyCall.ts): one
  // key for both, so nothing is shown, loaded or sounded twice.
  const activeCallKey = callKey(dialer.activeCall);
  const activeCallLeadId = dialer.activeCall?.leadId || null;
  const waitingLeadIds = dialer.mode === "ringbaba" && dialerMode ? (dialer.activity?.queue ?? []).map((row) => row.leadId) : [];
  const preloaded = useLeadPreload(agentSlug, waitingLeadIds);
  const callLeadFromQueue = activeCallLeadId
    ? leads.find((lead) => lead.leadId === activeCallLeadId) ?? null
    : null;
  const currentLead: QueueLead | null = activeCallLeadId
    ? (dialerLead?.leadId === activeCallLeadId ? dialerLead : null) ?? callLeadFromQueue
    : dialerMode
      ? null
      : leads[currentIndex] ?? null;
  const currentLeadId = currentLead?.leadId;
  // Derived, so the form is empty on the first render after a lead change too.
  const form: CallsFormState = formForLead(formSlot, currentLeadId);
  // Detail for the lead on screen only; the previous lead's detail is ignored
  // until the new one has loaded.
  const activeDetail =
    detail && currentLeadId && detail.lead.id === currentLeadId ? detail : null;
  // Writes for a lead that is no longer on screen are dropped.
  const updateForm = (
    leadId: string,
    patch: (prev: CallsFormState) => CallsFormState,
  ) => {
    if (currentLeadIdRef.current !== leadId) return;
    setFormSlot((slot) => ({
      leadId,
      values: patch(slot && slot.leadId === leadId ? slot.values : emptyForm()),
    }));
  };

  useEffect(() => {
    if (!activeCallLeadId) {
      setDialerLead(null);
      return;
    }
    const inQueue = leads.find((lead) => lead.leadId === activeCallLeadId);
    if (inQueue) {
      setDialerLead(inQueue);
      return;
    }
    const ready = preloaded(activeCallLeadId);
    if (ready) {
      setDialerLead(queueLeadFromDetail(ready));
      return;
    }
    let cancelled = false;
    agentCallsApi
      .detail(activeCallLeadId, agentSlug)
      .then((res) => {
        if (!cancelled) setDialerLead(queueLeadFromDetail(res));
      })
      .catch((err) => {
        if (!cancelled) setModal({ title: "Could not open the connected lead", message: errMessage(err) });
      });
    return () => {
      cancelled = true;
    };
    // Re-run per connected call, not on every queue refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCallKey, activeCallLeadId, agentSlug]);

  // Make a new connected call impossible to miss: a chime, and the tab title.
  const poppedCallRef = useRef<string | null>(null);
  const baseTitleRef = useRef<string>(typeof document !== "undefined" ? document.title : "");
  useEffect(() => {
    if (!activeCallKey) {
      if (poppedCallRef.current) document.title = baseTitleRef.current;
      poppedCallRef.current = null;
      return;
    }
    if (poppedCallRef.current === activeCallKey) return;
    if (!poppedCallRef.current) baseTitleRef.current = document.title;
    poppedCallRef.current = activeCallKey;
    if (dialer.activeCall?.callId !== dialer.restoredCallId) playChime();
  }, [activeCallKey, dialer.activeCall?.callId, dialer.restoredCallId]);
  useEffect(() => {
    if (activeCallKey && currentLead?.fullName) document.title = `● Live call: ${currentLead.fullName}`;
  }, [activeCallKey, currentLead?.fullName]);
  useEffect(() => () => {
    if (poppedCallRef.current) document.title = baseTitleRef.current;
  }, []);

  const handleHotCall = async (lead: QueueLead) => {
    setHotOpen(false);
    await dialer.manualDial(lead.leadId);
  };
  const handleHotOpen = (lead: QueueLead) => {
    const index = leads.findIndex((l) => l.leadId === lead.leadId);
    if (index >= 0) setCurrentIndex(index);
    setHotOpen(false);
  };

  const dialerOverlays = dialerPage ? (
    <>
      <HotLeadsPanel
        isOpen={hotOpen}
        onClose={() => setHotOpen(false)}
        hotLeads={hotLeads}
        dialer={dialer}
        onCall={handleHotCall}
        onOpenLead={dialerMode ? null : handleHotOpen}
      />
      <SimulatorPanel dialer={dialer} />
    </>
  ) : null;
  const dialerBar = dialerPage ? (
    <DialerBar dialer={dialer} hotCount={hotLeads.length} onOpenHot={() => setHotOpen(true)} />
  ) : null;

  useEffect(() => {
    currentLeadIdRef.current = currentLead?.leadId ?? null;
    setSelectedPhoneId(currentLead?.nextPhoneId ?? null);
    setCallBackDateError(undefined);
    // Only when the lead changes - a queue refetch must not undo the agent's
    // choice of number for the lead on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLead?.leadId]);

  // Detail: load whenever the selected lead changes
  useEffect(() => {
    const leadId = currentLead?.leadId;
    if (!leadId) return;
    let cancelled = false;
    const show = (res: LeadDetailResponse) => {
      setDetail(res);
      setSelectedPhoneId(res.nextPhone?.id ?? null);
      const nextForm = formFromDetail(res);
      // Keep a note the agent typed while this lead's details were loading;
      // text belonging to any other lead is dropped.
      setFormSlot((slot) => formAfterDetail(slot, res));
      setCallBackDateError(
        getLeadCallBackDateError(
          nextForm.callBackDate,
          res.brandState,
        ),
      );
    };
    // Loaded while the lead was waiting in the dialer: shown at once. What comes
    // now only brings the facts up to date and leaves the agent's form alone.
    const ready = preloaded(leadId);
    if (ready) show(ready);
    setDetailLoading(!ready);
    agentCallsApi
      .detail(leadId, agentSlug)
      .then((res) => {
        if (cancelled) return;
        if (ready) setDetail(res);
        else show(res);
      })
      .catch((err) => {
        if (cancelled || ready) return;
        setModal({ title: "Error", message: errMessage(err) });
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentLead?.leadId, agentSlug, preloaded]);

  // A result logged on this lead is applied to its numbers a few seconds later,
  // in the background, so the refetch that follows a log can still show the
  // number that was just used up as "next". While the server says the numbers are
  // updating, ask again, then move the selection to the real next number - unless
  // the agent has already picked a different one themselves.
  const numbersUpdating = activeDetail?.numbersUpdating === true;
  useEffect(() => {
    if (!numbersUpdating || !currentLeadId) return;
    const staleNextId = activeDetail?.nextPhone?.id ?? null;
    const timer = setTimeout(async () => {
      try {
        const res = await agentCallsApi.detail(currentLeadId, agentSlug);
        if (currentLeadIdRef.current !== currentLeadId) return;
        setDetail(res);
        if (!res.numbersUpdating) {
          setSelectedPhoneId((prev) =>
            prev === staleNextId ? (res.nextPhone?.id ?? null) : prev,
          );
        }
      } catch {
        // Keep what is on screen; the next log or refresh resyncs it.
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [numbersUpdating, currentLeadId, agentSlug, activeDetail]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.sessionStorage.removeItem(LEGACY_PENDING_OUTCOME_KEY);
  }, []);

  const handleSelectLead = (index: number) => setCurrentIndex(index);

  const handleSkip = async () => {
    if (!currentLead || dialer.activeCall) return;
    try {
      await agentCallsApi.skip(agentSlug, currentLead.leadId);
      const newLeads = leads.filter((_, i) => i !== currentIndex);
      setLeads(newLeads);
      setCurrentIndex(Math.min(currentIndex, Math.max(newLeads.length - 1, 0)));
    } catch (err) {
      setModal({ title: "Skip Failed", message: errMessage(err), direction: "right" });
    }
  };

  // A different lead on screen is a different submission: forget the last save.
  useEffect(() => {
    lastSavedRef.current = null;
  }, [currentLead?.leadId]);

  const handleOutcome = async (resultCode: string) => {
    if (!currentLead || outcomeBusyRef.current) return;
    // Without this lead's details the buttons are disabled; this guards a
    // click that gets through anyway. Nothing is logged in that case.
    if (!activeDetail) {
      setModal({
        title: "Lead Not Loaded",
        message:
          "This lead's details have not loaded, so the result was not saved. Select the lead again to retry.",
        direction: "top",
      });
      return;
    }

    const callbackError = getLeadCallBackDateError(
      form.callBackDate,
      activeDetail.brandState,
    );
    if (callbackError) {
      setCallBackDateError(callbackError);
      setModal({
        title: "Invalid Call Back Date",
        message: callbackError,
        direction: "top",
      });
      return;
    }

    const leadId = currentLead.leadId;
    // The same result on this lead and this phone was just saved, and the lead
    // is still on screen: do not log it a second time.
    if (isRepeatOfSaved(lastSavedRef.current, { leadId, phoneId: selectedPhoneId, resultCode })) {
      setOutcomeStatus({ text: `${resultCode} is already saved for this lead`, busy: false });
      return;
    }
    // Only text typed for this call is submitted; prefilled history never is.
    const submittedNotes = notesToSubmit(form.notes);
    // The Call Back Date is sent only when the agent changed it on this screen.
    const followUpDate = followUpForOutcome({
      resultCode,
      formDate: form.callBackDate,
      storedDate: activeDetail.brandState.followUpDate,
      pickedOnScreen:
        pickedCallBackRef.current?.leadId === leadId
          ? pickedCallBackRef.current.date
          : null,
    });
    // One id per logical submission: a retry after a failed request sends the
    // same id, so the backend cannot write the call log twice.
    const req = requestIdFor(
      pendingSubmitRef.current,
      submitKey({
        leadId,
        resultCode,
        notes: submittedNotes ?? "",
        followUpDate,
        phoneId: selectedPhoneId,
      }),
      () => globalThis.crypto.randomUUID(),
    );
    pendingSubmitRef.current = req.pending;
    outcomeBusyRef.current = true;
    setOutcomeLoading(true);
    setOutcomeStatus({ text: `Saving ${resultCode}…`, busy: true });
    // Tracks whether the result reached the server, so a later failure is
    // reported as "saved, but not refreshed" rather than "not saved".
    let saved = false;
    try {
      // 1) Save the result, then refresh this lead (next number, cleared
      //    notes). This is what the buttons wait for.
      if (dialer.activeCall && dialer.activeCall.leadId === leadId) {
        // A dialer call: same rules, and VICIdial is told so the next call comes.
        const sent = await dialer.sendOutcome({
          leadId,
          resultCode,
          notes: submittedNotes,
          followUpDate,
        });
        if (!sent) return;
        // A dialer result ends the notice left by an earlier Call Lead Back.
        setCallBackScheduled(null);
      } else {
        const res = await agentCallsApi.logResult({
          agentSlug,
          leadId,
          resultCode,
          notes: submittedNotes,
          followUpDate,
          source: "manual",
          leadPhoneId: selectedPhoneId ?? undefined,
          clientRequestId: req.id,
        });
        // Call Lead Back books two call backs; any other result ends the
        // notice left by an earlier one.
        setCallBackScheduled(
          res?.callBackSchedule
            ? {
                leadName: currentLead.fullName,
                firstTouch: res.callBackSchedule.firstTouch,
                secondTouch: res.callBackSchedule.secondTouch,
              }
            : null,
        );
      }
      saved = true;
      pendingSubmitRef.current = null;
      lastSavedRef.current = { leadId, phoneId: selectedPhoneId, resultCode };
      // The picked date has been used (or replaced by the result's own rule).
      if (pickedCallBackRef.current?.leadId === leadId) {
        pickedCallBackRef.current = null;
      }
      // Saved: clear the note that was just submitted. This happens before the
      // refresh, so a failed refresh cannot leave it in the box to be sent again.
      updateForm(leadId, (prev) => ({
        ...prev,
        notes: notesAfterSave(prev.notes, submittedNotes ?? ""),
      }));

      const detailRes = await agentCallsApi.detail(leadId, agentSlug);
      // The agent may have moved to another lead while this was saving; that
      // lead's own detail load owns the screen then.
      if (currentLeadIdRef.current === leadId) {
        setDetail(detailRes);
        // Rotation may have moved on (an unanswered number hands over to the
        // next one), so the next attempt starts from the new pick.
        setSelectedPhoneId(detailRes.nextPhone?.id ?? null);
        const nextForm = formFromDetail(detailRes);
        updateForm(leadId, (prev) => ({ ...nextForm, notes: prev.notes }));
        setCallBackDateError(
          getLeadCallBackDateError(
            nextForm.callBackDate,
            detailRes.brandState,
          ),
        );
      }
    } catch (err) {
      setOutcomeStatus(null);
      if (saved) {
        setOutcomeStatus({
          text: `${resultCode} saved · lead not refreshed`,
          busy: false,
        });
        setModal({
          title: "Result Saved",
          message:
            "Your result was saved, but this lead could not be refreshed. Reload the page before logging the next call.",
          direction: "top",
        });
      } else {
        setModal({
          title: "Result Not Saved",
          message: errMessage(err),
          direction: "top",
        });
      }
      return;
    } finally {
      outcomeBusyRef.current = false;
      setOutcomeLoading(false);
    }

    // 2) The result is saved. Reload the queue in the background (it is the
    //    slow call); if this lead has left the queue, the next one moves onto
    //    the screen when it arrives.
    const seq = ++outcomeSeqRef.current;
    // A newer click owns the status line; an older save must not overwrite it.
    const report = (text: string, busy: boolean) => {
      if (seq === outcomeSeqRef.current && !outcomeBusyRef.current) {
        setOutcomeStatus({ text, busy });
      }
    };
    report(`${resultCode} saved · updating queue…`, true);
    try {
      await reloadQueue();
      report(
        currentLeadIdRef.current === leadId
          ? `${resultCode} saved`
          : `${resultCode} saved for the previous lead`,
        false,
      );
    } catch {
      // The result itself is saved; the 90s refetch will catch the queue up.
      report(`${resultCode} saved · queue refresh failed`, false);
    }
  };

  // The one-click voicemail saves its own result; the list catches up behind it.
  const handleVoicemail = async () => {
    if (!(await dialer.leaveVoicemail())) return;
    setCallBackScheduled(null);
    void reloadQueue().catch(() => undefined);
  };

  // A finished "saved" note fades after a few seconds.
  useEffect(() => {
    if (!outcomeStatus || outcomeStatus.busy) return;
    const timer = setTimeout(() => setOutcomeStatus(null), 5000);
    return () => clearTimeout(timer);
  }, [outcomeStatus]);

  const handleMarkVoid = async (value: boolean) => {
    if (!currentLead) return;
    const leadId = currentLead.leadId;
    updateForm(leadId, (prev) => ({ ...prev, notWorkAnymore: value }));
    if (!value) return;
    try {
      await agentCallsApi.markVoid(agentSlug, leadId, value);
      const newLeads = leads.filter((_, i) => i !== currentIndex);
      setLeads(newLeads);
      setCurrentIndex(Math.min(currentIndex, Math.max(newLeads.length - 1, 0)));
    } catch (err) {
      updateForm(leadId, (prev) => ({ ...prev, notWorkAnymore: false }));
      setModal({ title: "Error", message: errMessage(err), direction: "bottom" });
    }
  };

  // After a number is added on the phone card: reload the detail so the new
  // number is listed, keeping the agent's current selection.
  const refreshPhones = async () => {
    if (!currentLead) return;
    try {
      const res = await agentCallsApi.detail(currentLead.leadId, agentSlug);
      if (currentLeadIdRef.current !== currentLead.leadId) return;
      setDetail(res);
      setSelectedPhoneId((prev) => prev ?? res.nextPhone?.id ?? null);
    } catch (err) {
      setModal({ title: "Error", message: errMessage(err) });
    }
  };

  // Resolves true when the card can leave edit mode.
  const handleEmailSave = async (value: string): Promise<boolean> => {
    if (!currentLead || !activeDetail || emailSaving) return false;
    const email = value.trim();
    if (email === (activeDetail.lead.email ?? "")) return true;
    const leadId = currentLead.leadId;
    setEmailSaving(true);
    try {
      await agentCallsApi.updateEmail(leadId, email);
      if (currentLeadIdRef.current === leadId) {
        setDetail((prev) =>
          prev ? { ...prev, lead: { ...prev.lead, email } } : prev,
        );
        updateForm(leadId, (prev) => ({ ...prev, email }));
      }
      return true;
    } catch (err) {
      setModal({ title: "Email Not Saved", message: errMessage(err) });
      return false;
    } finally {
      setEmailSaving(false);
    }
  };

  const handleFollowUpDate = async (date: string) => {
    const lastCalled = activeDetail?.brandState.lastCalledDate ?? "";
    const error = getCallBackDateError(date, lastCalled);
    setCallBackDateError(error);
    if (error) return;

    if (currentLead) {
      updateForm(currentLead.leadId, (prev) => ({
        ...prev,
        callBackDate: date,
      }));
    }
    if (!currentLead || !date) return;
    const leadId = currentLead.leadId;
    try {
      await agentCallsApi.followUp(agentSlug, leadId, date);
      pickedCallBackRef.current = { leadId, date };
      // Record the saved date on this lead's detail, so the next outcome only
      // resubmits the date if it changes again. Ignored if the lead moved on.
      if (currentLeadIdRef.current === leadId) {
        setDetail((prev) =>
          prev && prev.lead.id === leadId
            ? {
                ...prev,
                brandState: { ...prev.brandState, followUpDate: date },
              }
            : prev,
        );
      }
    } catch (err) {
      setModal({
        title: "Call Back Date Not Saved",
        message: errMessage(err),
        direction: "top",
      });
    }
  };

  // Newest first, for this page only. The shared history helper keeps its
  // original order because Call Logs and the Lead view depend on it.
  const historyEntries = activeDetail
    ? sortNewestFirst(
        getHistoryEntries(
          activeDetail.history,
          activeDetail.brandState.brandCode,
        ),
      )
    : [];

  if (queueLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-slate-500 dark:text-gray-400">
          Loading queue…
        </p>
      </div>
    );
  }

  // Dialer mode between calls (or while the connected lead is still loading).
  if (dialerMode && !currentLead) {
    return (
      <div className="min-h-full bg-slate-50 dark:bg-gray-950">
        <CallsHeader leads={leads} currentIndex={currentIndex} onSelectLead={handleSelectLead} onSkip={handleSkip} dialerMode />
        <main className="space-y-4 px-4 py-4 sm:px-4 sm:py-6">
          {dialerBar}
          {dialer.activeCall ? (
            // The call is live before the lead's details have loaded: show the
            // live call card at once (timer, number, Hang up, Keypad). It sits
            // in the same place as on the full page below, so React keeps the
            // same card when the details arrive and nothing jumps.
            <LiveCallCard dialer={dialer} lead={null} onVoicemail={handleVoicemail} />
          ) : (
            <DialerWaitingView dialer={dialer} hotCount={hotLeads.length} onOpenHot={() => setHotOpen(true)} />
          )}
        </main>
        {dialerOverlays}
      </div>
    );
  }

  const timezoneFilter = (
    <QueueTimezoneFilter value={timezone} onChange={setTimezone} />
  );

  if (!currentLead) {
    if (!timezone) {
      if (!dialerPage) return <EmptyState message="No leads in the queue right now." />;
      return (
        <div className="min-h-full space-y-4 bg-slate-50 px-4 py-4 dark:bg-gray-950">
          {dialerBar}
          <EmptyState message="No leads in the queue right now." />
          {dialerOverlays}
        </div>
      );
    }
    // Filtered to an empty timezone: keep the filter reachable so the agent
    // can switch back instead of being stranded on a blank page.
    return (
      <div className="min-h-full space-y-3 bg-slate-50 px-4 py-4 sm:py-6 dark:bg-gray-950">
        {dialerBar}
        <QueuePriorityNotice leads={leads} timezone={timezone}>
          {timezoneFilter}
        </QueuePriorityNotice>
        <EmptyState message={`No ${timezone} leads in the queue right now.`} />
        {dialerOverlays}
      </div>
    );
  }

  return (
    <div className="min-h-full bg-slate-50 dark:bg-gray-950">
      <CallsHeader
        leads={leads}
        currentIndex={currentIndex}
        onSelectLead={handleSelectLead}
        onSkip={handleSkip}
        dialerMode={dialerMode}
      />

      <main className="space-y-3 px-4 py-4 sm:space-y-4 sm:px-4 sm:py-6">
        {dialerBar}
        {dialer.activeCall ? (
          <LiveCallCard dialer={dialer} lead={currentLead} onVoicemail={handleVoicemail} />
        ) : (
          <QueuePriorityNotice leads={leads} timezone={timezone}>
            {timezoneFilter}
          </QueuePriorityNotice>
        )}

        <HeroCard currentLead={currentLead} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-1">
            <PhoneCard
              leadId={currentLead.leadId}
              phones={activeDetail?.phones ?? []}
              selectedId={selectedPhoneId}
              onSelect={setSelectedPhoneId}
              fallbackPhone={currentLead.nextPhoneNumber ?? currentLead.phone}
              fallbackExtension={
                currentLead.nextPhoneNumber
                  ? currentLead.nextPhoneExtension
                  : currentLead.phoneExtension
              }
              onAdded={refreshPhones}
              onPreferredChanged={refreshPhones}
            />
            <CardShell>
              <IdentityCard
                form={form}
                leadName={currentLead.fullName}
                leadId={currentLead.leadId}
                onSaveEmail={handleEmailSave}
                emailSaving={emailSaving}
              />
              <WorkToggleRow
                value={form.notWorkAnymore}
                onChange={handleMarkVoid}
              />
            </CardShell>
            <DatesCard
              callBackDate={form.callBackDate}
              callBackDateError={callBackDateError}
              lastCalledDate={activeDetail?.brandState.lastCalledDate ?? ""}
              // Lead-wide (lead.leadFixedDate), not brandState.lastFixedDate:
              // a Fix flag lives only on the brand that raised it, so the
              // brand-scoped date stayed empty for every other brand's agent.
              lastFixedDate={formatEasternDate(activeDetail?.lead.leadFixedDate)}
              secondCallBackDate={activeDetail?.brandState.nextFollowUpDate ?? ""}
              onChangeCallBackDate={handleFollowUpDate}
            />
          </div>

          <div className="min-w-0 space-y-4 lg:col-span-2">
            <CallNotesCard
              notes={form.notes}
              onChange={(value) =>
                updateForm(currentLead.leadId, (prev) => ({
                  ...prev,
                  notes: value,
                }))
              }
              onSave={() => {}}
            />
            {callBackScheduled ? (
              <CallBackScheduledNotice
                info={callBackScheduled}
                onDismiss={() => setCallBackScheduled(null)}
              />
            ) : null}
            <CallOutcomeCard
              onSelect={handleOutcome}
              disabled={outcomeLoading || detailLoading || !activeDetail}
              status={outcomeStatus}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <HistoryCard
                title="Notes History"
                value={formatNotesEntries(historyEntries)}
                icon={NotebookText}
              />
              <HistoryCard
                title="Calls History"
                value={formatCallsEntries(historyEntries)}
                icon={MessageSquare}
              />
              <OtherContactsCard
                contacts={activeDetail?.relatedContacts ?? []}
                className="sm:col-span-2"
              />
            </div>
          </div>
        </div>

        <div className="h-4" />
      </main>

      {dialerOverlays}

      <Modal
        isOpen={Boolean(modal)}
        title={modal?.title}
        description={modal?.message}
        direction={modal?.direction}
        icon={<Info className="h-5 w-5" />}
        onClose={() => setModal(null)}
        primaryAction={{
          label: "Got it",
          onClick: () => setModal(null),
        }}
      />
    </div>
  );
}
