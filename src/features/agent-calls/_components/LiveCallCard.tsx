import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Grip, LoaderCircle, PhoneCall, PhoneOff, Voicemail } from "lucide-react";
import type { QueueLead } from "../_lib/apiTypes";
import type { DialerController } from "../_lib/useDialer";
import { callKey } from "../_lib/earlyCall";
import { voicemailButton } from "../_lib/voicemailButton";
import { DialerKeypad } from "./DialerKeypad";

const ZONES: Record<string, string> = {
  EST: "America/New_York",
  CST: "America/Chicago",
  MST: "America/Denver",
  PST: "America/Los_Angeles",
};

function elapsed(fromIso: string, toIso?: string): string {
  const s = Math.max(0, Math.floor(((toIso ? Date.parse(toIso) : Date.now()) - Date.parse(fromIso)) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// The keypad's natural width (17rem), kept clear of every viewport edge.
const PAD_WIDTH = 272;
const PAD_GAP = 8; // between the Keypad button and the popup
const PAD_MARGIN = 12; // kept free around the popup
const BOTTOM_SHEET_BREAKPOINT = 480;

type PadPlacement = { left: number; top: number; width: number; origin: string };

/**
 * Where the keypad popup hangs: a fixed layer anchored to the Keypad button,
 * right edges aligned, just below it. It flips above when there is no room
 * below and is clamped into the viewport; on phone-width screens it becomes a
 * centred bottom sheet. Run again on open, resize and scroll.
 */
function placePad(button: HTMLElement, pad: HTMLElement | null): PadPlacement {
  const rect = button.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Zoomed text can shrink the viewport: never let the pad be wider than it.
  const width = Math.min(PAD_WIDTH, Math.max(0, vw - PAD_MARGIN * 2));
  const height = pad?.offsetHeight ?? 0;

  if (vw < BOTTOM_SHEET_BREAKPOINT) {
    // Phones: reachable by thumb, centred, still above every edge.
    return {
      left: Math.round((vw - width) / 2),
      top: Math.max(PAD_MARGIN, Math.round(vh - height - PAD_MARGIN)),
      width,
      origin: "origin-bottom",
    };
  }

  const left = Math.round(Math.min(Math.max(PAD_MARGIN, rect.right - width), vw - width - PAD_MARGIN));
  const below = Math.round(rect.bottom + PAD_GAP);
  if (height > 0 && below + height > vh - PAD_MARGIN) {
    // No room below: hang it from the top edge of the button, else clamp to the viewport.
    const above = Math.round(rect.top - PAD_GAP - height);
    return {
      left,
      top: above >= PAD_MARGIN ? above : Math.max(PAD_MARGIN, vh - height - PAD_MARGIN),
      width,
      origin: above >= PAD_MARGIN ? "origin-bottom-right" : "origin-top-right",
    };
  }
  return { left, top: below, width, origin: "origin-top-right" };
}

// 48 px tall: the two controls an agent reaches for mid-conversation.
const control =
  "dialer-focus inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/**
 * The screen pop: shown above the lead's details the moment a person is
 * connected, so the agent sees who they are talking to before "hello" ends.
 * Notes and the outcome are the page's usual cards below, which save to this
 * same call: there is one call log, not a second system.
 *
 * It appears as soon as the call is known, before the lead's details have
 * loaded (`lead` is null for that moment): the timer, the number and Hang up
 * are there at once, and the name fills in without the card moving.
 */
export function LiveCallCard({
  dialer,
  lead,
  onVoicemail,
}: {
  dialer: DialerController;
  lead: QueueLead | null;
  /** The one-click voicemail (RingBABA). */
  onVoicemail: () => void;
}) {
  const call = dialer.activeCall;
  const reduceMotion = useReducedMotion();
  const [, tick] = useState(0);
  // The keypad starts closed on every call.
  const [padOpen, setPadOpen] = useState(false);
  const oneCall = callKey(call);
  useEffect(() => setPadOpen(false), [oneCall]);
  // After Hang up the call is over: the pad closes and cannot be opened again for this call.
  const padEnded = dialer.dtmfEnded;
  useEffect(() => {
    if (padEnded) setPadOpen(false);
  }, [padEnded]);

  // The pad is a floating popup anchored to its button, not a block in the card.
  const keypadButtonRef = useRef<HTMLButtonElement>(null);
  const padRef = useRef<HTMLDivElement>(null);
  const [padPlacement, setPadPlacement] = useState<PadPlacement | null>(null);
  // True once the closing animation is over, so the inline error appears only
  // after the popup (which shows the same error) has gone.
  const [padSettled, setPadSettled] = useState(true);
  useEffect(() => {
    if (padOpen) setPadSettled(false);
  }, [padOpen]);

  useLayoutEffect(() => {
    if (!padOpen) return;
    const button = keypadButtonRef.current;
    if (!button) return;
    const place = () => setPadPlacement(placePad(button, padRef.current));
    place();
    window.addEventListener("resize", place);
    // Capture phase also hears inner scroll containers, not just the page.
    window.addEventListener("scroll", place, true);
    // An error line inside the pad changes its height: keep it in the viewport.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    if (observer && padRef.current) observer.observe(padRef.current);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      observer?.disconnect();
    };
  }, [padOpen]);

  // Focus follows the pad in, and goes back to its button when the pad closes.
  const padWasOpen = useRef(false);
  useEffect(() => {
    if (padOpen && !padEnded) {
      padWasOpen.current = true;
      const frame = requestAnimationFrame(() => {
        padRef.current?.querySelector<HTMLButtonElement>('[data-testid="dialer-key-1"]')?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (!padWasOpen.current) return;
    padWasOpen.current = false;
    // After Hang up the button is disabled and would refuse focus. If the agent
    // dismissed the pad by clicking elsewhere, leave focus on what they clicked.
    const focusLeftInPad =
      !!padRef.current?.contains(document.activeElement) || document.activeElement === document.body;
    if (!padEnded && focusLeftInPad) keypadButtonRef.current?.focus({ preventScroll: true });
  }, [padOpen, padEnded]);

  // Escape, or a press anywhere outside the pad and its button, closes it. The
  // pad is non-modal: the rest of the card stays clickable while it is open.
  useEffect(() => {
    if (!padOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPadOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (padRef.current?.contains(target)) return;
      // The button toggles itself on click; closing here would make it reopen.
      if (keypadButtonRef.current?.contains(target)) return;
      setPadOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [padOpen]);

  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (!call) return null;
  const ended = dialer.endedCall;
  const voicemail = voicemailButton(dialer.voicemail);
  const zone = lead ? ZONES[(lead.timezone ?? "").trim().toUpperCase()] : undefined;
  const theirTime = zone
    ? new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date())
    : null;
  const company = lead ? [lead.companySymbol, lead.companyName].filter(Boolean).join(" · ") : "";

  return (
    <motion.section
      // One entrance per call: a short drop-in so the arrival is felt, skipped
      // for anyone who has asked their system for less motion.
      key={oneCall}
      initial={reduceMotion ? false : { opacity: 0, y: -10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      data-testid="live-call"
      data-lead-id={lead?.leadId ?? call.leadId}
      data-call-id={call.callId}
      aria-label={ended ? "Call ended" : "Live call"}
      className={`rounded-2xl border-2 bg-blue-50 p-4 shadow-md shadow-blue-200/60 sm:p-5 dark:bg-blue-950/40 dark:shadow-none ${
        ended ? "border-amber-500 dark:border-amber-500" : "border-blue-500 dark:border-blue-500"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div
          className={`flex min-w-[7.5rem] shrink-0 flex-col items-center rounded-xl px-4 py-2 text-white ${ended ? "bg-slate-600" : "bg-blue-600"}`}
        >
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
            {!ended && (
              <span aria-hidden="true" className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
            )}
            {ended ? "Call ended" : "Live call"}
          </span>
          {/* Fixed-width digits, so the timer does not wobble as it counts. */}
          <span role="timer" aria-label="Time on this call" className="font-mono text-3xl font-bold leading-tight tabular-nums">
            {elapsed(call.at, ended?.at)}
          </span>
        </div>

        <div className="min-w-0 flex-1 basis-64">
          <p className="truncate text-xl font-bold text-blue-950 sm:text-2xl dark:text-blue-50" title={lead?.fullName ?? undefined}>
            {lead ? lead.fullName : "Call connected"}
          </p>
          <p className="text-sm text-blue-900/80 dark:text-blue-100/80">
            {lead ? company : "Opening the lead's details…"}
            {company && " · "}
            {!lead && " · "}
            <PhoneCall aria-hidden="true" className="mb-0.5 inline h-3.5 w-3.5" /> <span className="tabular-nums">{call.phone}</span>
            {theirTime && lead && ` · their time ${theirTime} ${lead.timezone}`}
          </p>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {/* Not tied to dialer.busy: the pad stays usable between presses. */}
          <button
            ref={keypadButtonRef}
            type="button"
            onClick={() => setPadOpen((open) => !open)}
            data-testid="live-call-keypad"
            aria-expanded={padOpen && !padEnded}
            aria-controls="dialer-keypad"
            disabled={padEnded}
            title={
              padEnded
                ? "The call is over: no more digits can be pressed into it"
                : "Press digits into this call, for example to get through a phone menu"
            }
            className={`${control} border-2 ${
              padOpen && !padEnded
                ? "border-blue-600 bg-blue-600 text-white hover:bg-blue-500"
                : "border-blue-300 bg-white text-blue-900 hover:bg-blue-100 dark:border-blue-700 dark:bg-gray-900 dark:text-blue-100 dark:hover:bg-blue-900/40"
            }`}
          >
            <Grip aria-hidden="true" className="h-5 w-5" /> Keypad
            {dialer.dtmfDigits && !padOpen && (
              <span
                aria-label={`${dialer.dtmfDigits.length} digits pressed`}
                className="rounded-full bg-blue-100 px-1.5 text-xs tabular-nums text-blue-900 dark:bg-blue-900/60 dark:text-blue-100"
              >
                {dialer.dtmfDigits.length}
              </span>
            )}
          </button>
          {dialer.mode === "ringbaba" && (
            <button
              type="button"
              onClick={onVoicemail}
              data-testid="live-call-voicemail"
              disabled={dialer.busy || ended !== null}
              title={voicemail.title}
              className={`${control} px-5 ${
                voicemail.leaves
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30 hover:bg-blue-500"
                  : "border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
              }`}
            >
              {dialer.leavingVoicemail ? (
                <LoaderCircle aria-hidden="true" className="h-5 w-5 motion-safe:animate-spin" />
              ) : (
                <Voicemail aria-hidden="true" className="h-5 w-5" />
              )}
              {dialer.leavingVoicemail ? (voicemail.leaves ? "Leaving voicemail…" : "Hanging up…") : voicemail.label}
            </button>
          )}
          <button
            type="button"
            onClick={dialer.hangup}
            data-testid="live-call-hangup"
            disabled={dialer.busy || ended !== null}
            className={`${control} bg-red-600 px-5 text-white hover:bg-red-500 ${dialer.mode === "ringbaba" ? "sm:ml-4" : ""}`}
          >
            <PhoneOff aria-hidden="true" className="h-5 w-5" /> Hang up
          </button>
        </div>
      </div>

      {/* Rendered into <body>: position: fixed must not be trapped by the card's
          entrance transform, and the pad may hang past the card's edges. */}
      {createPortal(
        <AnimatePresence onExitComplete={() => setPadSettled(true)}>
          {padOpen && !padEnded && (
            <motion.div
              ref={padRef}
              key="keypad-popup"
              role="dialog"
              aria-label="Keypad"
              aria-modal="false"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0, transition: { duration: 0.12, ease: "easeIn" } }
                  : { opacity: 0, scale: 0.92, y: -6, transition: { duration: 0.12, ease: "easeIn" } }
              }
              transition={reduceMotion ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 30, mass: 0.9 }}
              style={{
                left: padPlacement?.left ?? 0,
                top: padPlacement?.top ?? 0,
                width: padPlacement?.width ?? PAD_WIDTH,
              }}
              className={`fixed z-50 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl shadow-xl shadow-slate-900/20 ring-1 ring-blue-900/10 dark:shadow-black/60 dark:ring-white/15 ${
                padPlacement?.origin ?? "origin-top-right"
              }`}
            >
              <DialerKeypad digits={dialer.dtmfDigits} error={dialer.dtmfError} onPress={dialer.sendDtmf} />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
      {!padOpen && padSettled && dialer.dtmfError && (
        <p role="alert" className="mt-2 text-right text-xs font-medium text-red-700 dark:text-red-300">
          Keypad: {dialer.dtmfError}
        </p>
      )}

      {ended && (
        <p role="status" data-testid="live-call-ended" className="mt-3 text-sm font-bold text-amber-800 dark:text-amber-200">
          {ended.by === "agent" ? "You hung up." : "The other side hung up."} Pick an outcome below to finish this call.
        </p>
      )}
      <p className="mt-3 text-xs text-blue-900/80 dark:text-blue-100/80">
        {dialer.mode === "ringbaba" && !ended && (
          <b>
            Reached a voicemail? Click {voicemail.label}
            {voicemail.leaves ? " after the beep" : ""}. It saves the call for you.{" "}
          </b>
        )}
        Type notes and pick an outcome below when you finish. They save to this call, in the same call history as every
        other call. The next call comes after you pick the outcome.
      </p>
    </motion.section>
  );
}
