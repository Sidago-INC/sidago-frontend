import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { createAuthedSocket } from "@/lib/socket";
import { tokenService } from "@/lib/token";
import {
  dialerApi,
  type ActiveCall,
  type AgentScreenLogin,
  type DialerActivity,
  type DialerMode,
  type DialerProgress,
  type DialerStatus,
  type SimulatorStatus,
  type VoicemailOption,
} from "./dialerApi";
import { callKey, confirmed, earlyCall, isEarly, isOfEarly, isSameCall, waitingLeadOf, type PhoneCall, type Waiting } from "./earlyCall";
import { forgetPhone, openPhone, phoneBelongsHere, rememberPhone } from "./ringbabaPhone";
import { describeAnswerMany, describeFeed, describeSimResult } from "./dialerMessages";
import { voicemailNotice } from "./voicemailButton";

const HEARTBEAT_MS = 30_000;
const ACTIVITY_MS = 5_000;
// The server knows of a call about 3 seconds after the phone does.
const UNCONFIRMED_MS = 10_000;
const AUTO_RUN_MS = 4_000;
// Keypad. VICIdial keeps only the latest unsent digits and the agent's hidden
// screen picks them up about once a second, so two requests close together can
// lose a digit. Sends are therefore spaced by this much, and everything pressed
// in between goes out together in the next one.
const DTMF_GAP_MS = 1_200;
// The most digits the backend accepts in one request.
const DTMF_MAX_PER_SEND = 20;
const DTMF_KEY = /^[0-9*#]$/;
// Shown for any keypad failure that is not one of the backend's own sentences.
const DTMF_FAILED = "The digits could not be sent. Try again.";

type EndedCall = { callId: string; by: "agent" | "them"; at: string };

type DtmfQueue = {
  /** The live call the queue belongs to; null between calls. */
  callId: string | null;
  /** Pressed, not sent yet. */
  pending: string;
  /** Everything pressed on this call that was sent or is waiting to be. */
  shown: string;
  inFlight: boolean;
  /** When the last request finished (ms). */
  lastSentAt: number;
  timer: ReturnType<typeof setTimeout> | null;
};

// What the simulator's "run calls automatically" plays out, roughly like a real
// cold-calling list: most calls ring out, some reach a machine, a few connect.
const AUTO_MIX: Array<{ pick: SimulatorStatus | "ANSWER"; weight: number }> = [
  { pick: "NA", weight: 50 },
  { pick: "AL", weight: 15 },
  { pick: "ANSWER", weight: 13 },
  { pick: "B", weight: 8 },
  { pick: "DC", weight: 5 },
  { pick: "AA", weight: 4 },
  { pick: "DROP", weight: 3 },
  { pick: "PDROP", weight: 2 },
];

function pickAuto(): SimulatorStatus | "ANSWER" {
  let r = Math.random() * AUTO_MIX.reduce((n, m) => n + m.weight, 0);
  for (const m of AUTO_MIX) {
    r -= m.weight;
    if (r <= 0) return m.pick;
  }
  return "NA";
}

function errMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message: string | string[] }).message;
    return Array.isArray(m) ? m.join(", ") : m;
  }
  return "Something went wrong.";
}

/**
 * The agent's predictive-dialing session on the Calls page.
 *
 * VICIdial does the dialing; this hook keeps the page in step with it: it
 * opens/closes the session, keeps a heartbeat (a closed tab ends the session),
 * listens on the private `dialer` socket for the screen pop — the moment a
 * person answers, `activeCall` names the lead to show — and polls `activity`
 * (what is in the dialer, why, and the calls logged automatically). Every
 * action leaves a plain-language `notice` saying what happened and what next.
 */
export function useDialer(agentSlug: string, opts: { enabled?: boolean } = {}) {
  // Off: the hook never asks the server, so the page shows no dialer at all.
  const hookEnabled = opts.enabled !== false;
  const [mode, setMode] = useState<DialerMode>("off");
  const [enabled, setEnabled] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [brand, setBrand] = useState("");
  const [status, setStatus] = useState<DialerStatus | "idle">("idle");
  const [agentScreen, setAgentScreen] = useState<AgentScreenLogin | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  // The call restored after a page refresh (no chime for that one).
  const [restoredCallId, setRestoredCallId] = useState<string | null>(null);
  const [activity, setActivity] = useState<DialerActivity | null>(null);
  // Where start-up has got to, and why when nothing can be dialed. Comes with
  // the session state, with every activity poll, and over the socket when a
  // feed run changes it: no polling of its own. Null on a backend that does
  // not report it yet.
  const [progress, setProgress] = useState<DialerProgress | null>(null);
  const [testPhonesOnly, setTestPhonesOnly] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  // Keypad (see "In-call keypad" below). Declared here because Hang up ends it.
  const dtmfRef = useRef<DtmfQueue>({ callId: null, pending: "", shown: "", inFlight: false, lastSentAt: 0, timer: null });
  // The call the agent has hung up on: its keypad is closed and takes no more digits.
  const [dtmfEndedCallId, setDtmfEndedCallId] = useState<string | null>(null);
  // The live call once it is over, and who ended it. Its lead stays on screen until the outcome is saved.
  const [endedCall, setEndedCall] = useState<EndedCall | null>(null);
  const hangingUpRef = useRef<string | null>(null);
  const leavingVoicemailRef = useRef<string | null>(null);
  const [dtmfDigits, setDtmfDigits] = useState("");
  const [dtmfError, setDtmfError] = useState<string | null>(null);

  const sessionOpen = status !== "idle" && status !== "ended";
  const available = mode !== "off" && enabled;
  const isSimulator = mode === "simulator";
  const waiting = activity ? activity.queue.length : null;

  /**
   * The call is over: nothing more may be pressed into it. Digits still waiting
   * are dropped, and a reply to one already on its way is ignored.
   */
  const callIsOver = useCallback((callId: string, by: EndedCall["by"]) => {
    const q = dtmfRef.current;
    if (q.timer) clearTimeout(q.timer);
    q.timer = null;
    q.pending = "";
    q.callId = null;
    setDtmfEndedCallId(callId);
    setDtmfError(null);
    setEndedCall((prev) => (prev?.callId === callId ? prev : { callId, by, at: new Date().toISOString() }));
  }, []);

  /** The server's call. When the phone was quicker, what was done with the early call goes over to it. */
  const confirmCall = useCallback((call: ActiveCall) => {
    const early = liveRef.current.activeCall;
    if (isSameCall(early, call)) {
      if (hangingUpRef.current === early.callId) hangingUpRef.current = call.callId;
      setDtmfEndedCallId((id) => (id === early.callId ? call.callId : id));
      setEndedCall((ended) => (ended?.callId === early.callId ? { ...ended, callId: call.callId } : ended));
    }
    setActiveCall((prev) => confirmed(prev, call));
    setStatus("on_call");
  }, []);

  // Initial state (also restores an open session — and a live call — after a reload).
  useEffect(() => {
    if (!hookEnabled) return;
    let cancelled = false;
    dialerApi
      .state(agentSlug)
      .then((s) => {
        if (cancelled) return;
        setMode(s.mode);
        setEnabled(s.enabled);
        setCanManage(Boolean(s.canManage));
        setBrand(s.brand);
        setStatus(s.session ? s.session.status : "idle");
        setProgress(s.progress ?? null);
        setTestPhonesOnly(Boolean(s.testPhonesOnly));
        if (s.activeCall) {
          setActiveCall(s.activeCall);
          setRestoredCallId(s.activeCall.callId);
          setNotice("You have a live call waiting for its outcome. Pick one below when you finish.");
        }
      })
      .catch(() => {
        // Dialer unavailable for this user: the page works exactly as before.
      });
    return () => {
      cancelled = true;
    };
  }, [agentSlug, hookEnabled]);

  // Private socket while a session is open. The agentSlug lets an admin who is
  // working this agent's page receive the agent's screen pop too.
  useEffect(() => {
    if (!sessionOpen) return;
    const socket = createAuthedSocket("/dialer", () => tokenService.getAccessToken(), { agentSlug });
    socketRef.current = socket;
    socket.on("dialer:call-connected", (payload: ActiveCall) => {
      confirmCall(payload);
    });
    socket.on("dialer:agent-state", (payload: { status: DialerStatus | null }) => {
      if (payload.status) setStatus(payload.status);
      if (payload.status === "ended") setAgentScreen(null);
    });
    socket.on("dialer:call-ended", (payload: { callId: string }) => {
      if (liveRef.current.activeCall?.callId !== payload.callId) return;
      const byAgent = hangingUpRef.current === payload.callId;
      callIsOver(payload.callId, byAgent ? "agent" : "them");
      if (!byAgent) setNotice("The other side hung up. Now pick an outcome for this call.");
    });
    // Normally the click's own answer has cleared the call by now. After a
    // reload in the middle of it, nobody is waiting for that answer.
    socket.on("dialer:voicemail-left", (payload: { callId: string }) => {
      if (liveRef.current.activeCall?.callId !== payload.callId) return;
      setActiveCall(null);
      setStatus((s) => (s === "on_call" ? "ready" : s));
    });
    socket.on("dialer:progress", (payload: DialerProgress) => {
      setProgress((prev) =>
        // The pushed event stamps dialingSince with the time of the feed run,
        // not the time the leads arrived. Keep the earlier time already known,
        // so "Waiting for an answer" does not fall back to "Dialing".
        prev && prev.stage === "dialing" && payload.stage === "dialing" && prev.dialingSince
          ? { ...payload, dialingSince: prev.dialingSince }
          : payload,
      );
    });
    socket.on("dialer:error", (payload: { error: string }) => setError(payload.error));
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [sessionOpen, agentSlug, callIsOver, confirmCall]);

  // Heartbeat: if the tab closes, the server ends the session within minutes.
  useEffect(() => {
    if (!sessionOpen) return;
    const id = setInterval(() => {
      dialerApi.heartbeat(agentSlug).catch(() => undefined);
    }, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [sessionOpen, agentSlug]);

  // RingBABA: the agent's browser phone, a hidden frame that carries the sound.
  // Only in the tab that started dialing (it survives a refresh there): a
  // manager looking at this agent's page must not take over their phone.
  const phoneWanted = mode === "ringbaba" && sessionOpen && phoneBelongsHere(agentSlug);
  // Stop signs the phone out before the page hears that the session is over;
  // the phone then reports "signed out", which is no news to the agent.
  const stopping = useRef(false);
  useEffect(() => {
    if (!phoneWanted) return;
    return openPhone({
      token: () => dialerApi.phoneToken(agentSlug).then((r) => r.token),
      onReady: () => {
        setError(null); // an earlier try may have failed
        dialerApi
          .phoneReady(agentSlug)
          .then((r) => setStatus((s) => (s === "starting" ? r.status : s)))
          .catch((err) => setError(errMessage(err)));
      },
      onError: (message) => {
        if (!stopping.current) setError(message);
      },
      onConnected: (call) => earlyRef.current.connected(call),
      onEnded: (call) => earlyRef.current.ended(call),
    });
  }, [phoneWanted, agentSlug]);

  // The leads in the dialer at the last look, each with the number it was sent with.
  const waitingRef = useRef<readonly Waiting[]>([]);
  const refreshActivity = useCallback(async () => {
    try {
      const a = await dialerApi.activity(agentSlug);
      setActivity(a);
      waitingRef.current = a.queue;
      if (a.progress !== undefined) setProgress(a.progress);
      return a;
    } catch {
      return null;
    }
  }, [agentSlug]);

  // The phone's own news (earlyCall.ts). In a ref, so the phone is never opened
  // again because one of these changed.
  const earlyRef = useRef({ connected: (_call: PhoneCall): void => undefined, ended: (_call: PhoneCall): void => undefined });
  useEffect(() => {
    earlyRef.current = {
      connected: (call) => {
        // Only calls the dialer placed. The server tells the page about a clicked call.
        if (call?.direction !== "auto") return;
        const live = liveRef.current.activeCall;
        const found = waitingLeadOf(call, waitingRef.current);
        if (live) {
          const bothNamed = Boolean(live.recordId && call.id);
          // This call again: the phone repeats itself after a reconnect.
          if (bothNamed ? live.recordId === call.id : found !== null && live.attemptCode === found.code) return;
          // A call from the server that RingBABA's id cannot tell from this one
          // (restored after a refresh, or clicked): the server's word only.
          if (!bothNamed && !isEarly(live)) return;
        }
        const early = earlyCall(call, found);
        setActiveCall(early);
        setStatus("on_call");
        if (found?.leadId) return;
        // Sent to the dialer since the last look: look again. When several
        // waiting leads were sent with this number, the server says which.
        void refreshActivity().then(() => {
          const now = waitingLeadOf(call, waitingRef.current);
          if (now?.leadId) setActiveCall((prev) => (prev?.callId === early.callId && !prev.leadId ? { ...prev, leadId: now.leadId, attemptCode: now.code } : prev));
        });
      },
      ended: (call) => {
        const early = liveRef.current.activeCall;
        if (!call || !isOfEarly(early, call)) return;
        const callId = early!.callId;
        // Over before the server knew of it. The server opens the call for its
        // outcome if there is one to pick; if it stays silent, there is none.
        setTimeout(() => {
          if (liveRef.current.activeCall?.callId !== callId) return;
          setActiveCall(null);
          setStatus((s) => (s === "on_call" ? "ready" : s));
        }, UNCONFIRMED_MS);
      },
    };
  }, [refreshActivity]);

  /** The server's id of the live call. Asked for in the first seconds of a call, it is waited for. */
  const serverCallId = useCallback(async (): Promise<string | null> => {
    const key = callKey(liveRef.current.activeCall);
    for (let waited = 0; waited < UNCONFIRMED_MS; waited += 100) {
      const call = liveRef.current.activeCall;
      if (!call || callKey(call) !== key) return null;
      if (!isEarly(call)) return call.callId;
      await new Promise((done) => setTimeout(done, 100));
    }
    return null;
  }, []);

  // What is in the dialer, refreshed while dialing.
  useEffect(() => {
    if (!sessionOpen) {
      setActivity(null);
      setProgress(null);
      return;
    }
    void refreshActivity();
    const id = setInterval(() => void refreshActivity(), ACTIVITY_MS);
    return () => clearInterval(id);
  }, [sessionOpen, refreshActivity]);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      return await fn();
    } catch (err) {
      setError(errMessage(err));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  // Show a connected call straight from the HTTP reply; the socket event that
  // follows carries the same call and changes nothing.
  const showConnected = useCallback((call: ActiveCall | null | undefined) => {
    if (!call) return;
    confirmCall(call);
  }, [confirmCall]);

  const start = useCallback(
    () =>
      run(async () => {
        stopping.current = false;
        const res = await dialerApi.start(agentSlug);
        if (res.mode === "ringbaba") rememberPhone(agentSlug);
        setMode(res.mode);
        setAgentScreen(res.agentScreen);
        setStatus(res.session?.status ?? "ready");
        await refreshActivity();
        setNotice(
          res.mode === "simulator"
            ? 'Dialing started. On staging nothing rings by itself: use the simulator panel (bottom right), e.g. "Run calls automatically".'
            : "Dialing started. When someone answers, their details open here and you hear a chime.",
        );
      }),
    [agentSlug, run, refreshActivity],
  );
  const pause = useCallback(
    () =>
      run(async () => {
        await dialerApi.pause(agentSlug);
        setStatus("paused");
        setNotice("Paused. No new calls will come to you until you click Resume.");
      }),
    [agentSlug, run],
  );
  const resume = useCallback(
    () =>
      run(async () => {
        await dialerApi.resume(agentSlug);
        setStatus("ready");
        setNotice("Resumed. Waiting for the next call.");
      }),
    [agentSlug, run],
  );
  const stop = useCallback(
    () =>
      run(async () => {
        stopping.current = true;
        let answered: string | undefined;
        try {
          const res = await dialerApi.stop(agentSlug);
          if (res.status === "on_call") answered = res.message ?? "Someone has just answered. Talk to them first, then click Stop again.";
        } catch (err) {
          stopping.current = false; // still dialing, so the phone's errors count
          throw err;
        }
        if (answered) {
          stopping.current = false;
          setNotice(answered);
          return;
        }
        forgetPhone(agentSlug);
        setAutoRun(false);
        setStatus("ended");
        setAgentScreen(null);
        setActiveCall(null);
        setNotice("Dialing stopped. To go back to normal work, open Calls in the menu.");
      }),
    [agentSlug, run],
  );
  const hangup = useCallback(
    () =>
      run(async () => {
        const callId = liveRef.current.activeCall?.callId ?? null;
        hangingUpRef.current = callId;
        try {
          await dialerApi.hangup(agentSlug);
        } catch (err) {
          hangingUpRef.current = null;
          throw err;
        }
        // The server's id may have replaced the early one meanwhile (confirmCall).
        const over = hangingUpRef.current ?? callId;
        if (over) callIsOver(over, "agent");
        setNotice("Hung up. Now pick an outcome for this call.");
      }),
    [agentSlug, run, callIsOver],
  );
  // ── Voicemail button (RingBABA) ──
  // Null until the server has said what it will do for this call.
  const [voicemailOption, setVoicemailOption] = useState<(VoicemailOption & { callId: string }) | null>(null);
  const [leavingVoicemail, setLeavingVoicemail] = useState(false);
  const liveCallId = activeCall && !isEarly(activeCall) ? activeCall.callId : null;
  useEffect(() => {
    if (!liveCallId || mode !== "ringbaba") return;
    let gone = false;
    dialerApi
      .voicemailOption(agentSlug, liveCallId)
      .then((option) => {
        if (!gone) setVoicemailOption({ ...option, callId: liveCallId });
      })
      .catch(() => {
        // The button keeps its usual words; the server decides again on the click.
      });
    return () => {
      gone = true;
    };
  }, [agentSlug, liveCallId, mode]);

  /** One click: the recording goes on the voicemail, the call is logged and the next one can come. */
  const leaveVoicemail = useCallback(async () => {
    const key = callKey(liveRef.current.activeCall);
    // A double click arrives before the button is off.
    if (!key || leavingVoicemailRef.current === key) return false;
    leavingVoicemailRef.current = key;
    setLeavingVoicemail(true);
    let callId: string | null = null;
    const res = await run(async () => {
      callId = await serverCallId();
      if (!callId) throw new Error("The voicemail could not be left. You are still on the call: click Hang up, then pick an outcome below.");
      // Only until the reply: a refused click must not leave "You hung up" behind.
      hangingUpRef.current = callId;
      return dialerApi.leaveVoicemail(agentSlug, callId);
    });
    leavingVoicemailRef.current = null;
    setLeavingVoicemail(false);
    if (!res) {
      hangingUpRef.current = null;
      return false;
    }
    // The next call may already be on the screen: it stays.
    if (callKey(liveRef.current.activeCall) === key) {
      setActiveCall(null);
      setStatus((s) => (s === "on_call" ? "ready" : s));
    }
    setNotice(voicemailNotice(res));
    void refreshActivity();
    return true;
  }, [agentSlug, run, refreshActivity, serverCallId]);

  const manualDial = useCallback(
    (leadId: string) =>
      run(async () => {
        const res = await dialerApi.manualDial(agentSlug, leadId);
        showConnected(res.call);
        setNotice(
          isSimulator
            ? "Calling. In the simulator the person answers straight away: talk, then pick an outcome below."
            : "Calling. Talk when they answer, then pick an outcome below.",
        );
        return res;
      }),
    [agentSlug, run, showConnected, isSimulator],
  );

  // ── In-call keypad ──
  // Deliberately outside run() and the shared `busy` flag: Hang up and the pad
  // stay usable between presses. Each press joins `pending`; it is sent at once
  // when no request is in flight and DTMF_GAP_MS has passed since the last
  // one, otherwise everything pending goes out together when that becomes
  // true. One request at a time, so the order is always kept.

  const flushDtmf: () => void = useCallback(() => {
    const q = dtmfRef.current;
    if (q.timer) {
      clearTimeout(q.timer);
      q.timer = null;
    }
    if (q.inFlight || !q.pending || !q.callId) return;
    const wait = q.lastSentAt + DTMF_GAP_MS - Date.now();
    if (wait > 0) {
      q.timer = setTimeout(flushDtmf, wait);
      return;
    }
    const callId = q.callId;
    const digits = q.pending.slice(0, DTMF_MAX_PER_SEND);
    q.pending = q.pending.slice(DTMF_MAX_PER_SEND);
    q.inFlight = true;
    dialerApi
      .sendDtmf(agentSlug, digits)
      .then(() => {
        if (dtmfRef.current.callId === callId) setDtmfError(null);
      })
      .catch((err: unknown) => {
        // That call is over: its digits and its error no longer matter.
        if (dtmfRef.current.callId !== callId) return;
        // Refused. Drop these digits and any pressed since from the line, so
        // it shows only what went into the call, and say why in plain words.
        const lost = digits.length + q.pending.length;
        q.pending = "";
        q.shown = q.shown.slice(0, Math.max(0, q.shown.length - lost));
        setDtmfDigits(q.shown);
        // The backend's own refusals (400, 409) are plain sentences written
        // for the agent. Anything else ("Failed to fetch", "Internal server
        // error") is not, and gets one plain sentence instead.
        const status = err && typeof err === "object" && "status" in err ? (err as { status?: unknown }).status : undefined;
        setDtmfError(status === 400 || status === 409 ? errMessage(err) : DTMF_FAILED);
      })
      .finally(() => {
        q.inFlight = false;
        q.lastSentAt = Date.now();
        flushDtmf();
      });
  }, [agentSlug]);

  /** One keypad press (0-9, * or #) into the live call. Ignored when no call is live, and after Hang up. */
  const sendDtmf = useCallback(
    (key: string) => {
      const q = dtmfRef.current;
      if (!q.callId || !DTMF_KEY.test(key)) return;
      q.pending += key;
      q.shown += key;
      setDtmfDigits(q.shown);
      flushDtmf();
    },
    [flushDtmf],
  );

  // A new call starts with an empty digit line; when the call ends, anything
  // still waiting is dropped (it must never play into the next call).
  const dtmfCallId = callKey(activeCall);
  useEffect(() => {
    const q = dtmfRef.current;
    if (q.timer) clearTimeout(q.timer);
    q.timer = null;
    q.callId = dtmfCallId;
    q.pending = "";
    q.shown = "";
    setDtmfDigits("");
    setDtmfError(null);
    return () => {
      if (q.timer) clearTimeout(q.timer);
      q.timer = null;
      q.callId = null;
      q.pending = "";
    };
  }, [dtmfCallId]);

  /** Outcome for the active dialer call. Returns false if it could not be saved. */
  const sendOutcome = useCallback(
    async (args: { leadId: string; resultCode: string; notes?: string; followUpDate?: string }) => {
      if (!activeCall) return false;
      const res = await run(async () => {
        const callId = await serverCallId();
        if (!callId) throw new Error("This call is not saved yet, so the outcome could not be saved. Please pick it again in a moment.");
        return dialerApi.outcome({ agentSlug, callId, ...args });
      });
      if (!res) return false;
      setActiveCall(null);
      setStatus((s) => (s === "on_call" ? "ready" : s));
      setNotice(res.warning ?? `Outcome "${args.resultCode}" saved to this call. Waiting for the next one.`);
      void refreshActivity();
      return true;
    },
    [activeCall, agentSlug, run, refreshActivity, serverCallId],
  );

  // ── Staging simulator ──
  const sim = {
    tick: () =>
      run(async () => {
        const res = await dialerApi.simTick(agentSlug);
        const a = await refreshActivity();
        setNotice(describeFeed(res.feed?.brands?.find((b) => b.brand === brand), a ? a.queue.length : null));
        return res;
      }),
    answer: () =>
      run(async () => {
        const res = await dialerApi.simAnswer(agentSlug);
        if (!res.ok) throw new Error(`The call could not be connected (${res.reason ?? "unknown"}).`);
        showConnected(res.call);
        await refreshActivity();
        setNotice("A person answered. Their details are on screen: talk, then pick an outcome below.");
        return res;
      }),
    answerMany: (count: number) =>
      run(async () => {
        const res = await dialerApi.simAnswerMany(agentSlug, count);
        showConnected(res.call);
        await refreshActivity();
        setNotice(describeAnswerMany(res));
        return res;
      }),
    result: (s: SimulatorStatus) =>
      run(async () => {
        const res = await dialerApi.simResult(agentSlug, s);
        await refreshActivity();
        setNotice(describeSimResult(res));
        return res;
      }),
  };

  // ── Simulator: run calls automatically ──
  // Plays out one call every few seconds with a realistic mix, refills the
  // dialer when it runs dry, and waits while a call is live or the agent is
  // paused — so a tester can just watch the page behave like a real shift.
  const liveRef = useRef({ activeCall, status, brand });
  useEffect(() => {
    liveRef.current = { activeCall, status, brand };
  }, [activeCall, status, brand]);
  const autoBusy = useRef(false);
  useEffect(() => {
    if (!autoRun || !sessionOpen || !isSimulator) return;
    const id = setInterval(async () => {
      const live = liveRef.current;
      if (autoBusy.current || live.activeCall || live.status !== "ready") return;
      autoBusy.current = true;
      try {
        const a = await dialerApi.activity(agentSlug);
        if (a.queue.length === 0) {
          const res = await dialerApi.simTick(agentSlug);
          const after = await refreshActivity();
          const report = res.feed?.brands?.find((b) => b.brand === live.brand);
          if (!after || after.queue.length === 0) {
            setAutoRun(false);
            setNotice(`Automatic calling stopped: nothing left to dial. ${describeFeed(report, 0)}`);
          } else {
            setNotice(describeFeed(report, after.queue.length));
          }
          return;
        }
        const pick = pickAuto();
        if (pick === "ANSWER") {
          const res = await dialerApi.simAnswer(agentSlug);
          showConnected(res.call);
          setNotice("A person answered. Their details are on screen: talk, then pick an outcome below.");
        } else {
          setNotice(describeSimResult(await dialerApi.simResult(agentSlug, pick)));
        }
        await refreshActivity();
      } catch (err) {
        setAutoRun(false);
        setError(`Automatic calling stopped: ${errMessage(err)}`);
      } finally {
        autoBusy.current = false;
      }
    }, AUTO_RUN_MS);
    return () => clearInterval(id);
  }, [autoRun, sessionOpen, isSimulator, agentSlug, refreshActivity, showConnected]);

  return {
    mode,
    enabled,
    canManage,
    brand,
    available,
    isSimulator,
    status,
    sessionOpen,
    agentScreen,
    activeCall,
    restoredCallId,
    activity,
    progress,
    testPhonesOnly,
    waiting,
    autoRun,
    setAutoRun,
    busy,
    error,
    notice,
    clearMessages: () => {
      setError(null);
      setNotice(null);
    },
    start,
    pause,
    resume,
    stop,
    hangup,
    /** RingBABA: the one-click voicemail. `voicemail` is null until it is known what the click will do. */
    leaveVoicemail,
    leavingVoicemail,
    voicemail: activeCall !== null && voicemailOption?.callId === activeCall.callId ? voicemailOption : null,
    /** Keypad: the digits pressed on the live call, the last refusal (plain words), and one press. */
    dtmfDigits,
    dtmfError,
    sendDtmf,
    /** True once Hang up has succeeded on the live call: its keypad is closed for good. */
    dtmfEnded: activeCall !== null && dtmfEndedCallId === activeCall.callId,
    /** Set once the live call is over: who hung up, and when. */
    endedCall: activeCall !== null && endedCall?.callId === activeCall.callId ? endedCall : null,
    manualDial,
    sendOutcome,
    sim,
  };
}

export type DialerController = ReturnType<typeof useDialer>;
