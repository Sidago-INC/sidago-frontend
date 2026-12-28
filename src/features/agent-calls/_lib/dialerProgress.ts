import type { DialerProgress, DialerStatus, NothingToDialReason } from "./dialerApi";

// What the agent is told between calls: where start-up has got to, and one
// plain sentence when nothing can be dialed. Pure functions, so the wording can
// be tested without a browser. The backend sends codes and numbers
// (dialer-progress.ts there); every sentence an agent reads is written here.

/** The stage shown on screen. Finer than the backend's: its "dialing" is split in two by time. */
export type ScreenStage =
  | "connecting_phone"
  | "loading_leads"
  | "dialing"
  | "waiting_for_answer"
  | "nothing_to_dial"
  | "paused"
  | "on_call"
  /** A backend that does not report progress yet: the screen falls back to its old wording. */
  | "unknown";

/** The start-up steps, in the order they happen. */
export const START_STEPS: ReadonlyArray<{ stage: ScreenStage; label: string }> = [
  { stage: "connecting_phone", label: "Connecting your phone" },
  { stage: "loading_leads", label: "Loading your leads" },
  { stage: "dialing", label: "Dialing" },
  { stage: "waiting_for_answer", label: "Waiting for an answer" },
];

/**
 * The dialer does not report the moment a call starts to ring, only when the
 * leads reached it. "Dialing" is shown as they arrive and "Waiting for an
 * answer" this long after.
 */
export const WAITING_FOR_ANSWER_AFTER_MS = 6_000;

/**
 * The stage to show. The session status this page already holds is the final
 * word (a click on Pause shows at once); the backend's progress adds the detail
 * while the agent is ready.
 *
 * `shownBefore` is the stage this screen showed last. `dialingSince` is the
 * oldest lead still in the dialer, so every refill makes it recent again;
 * once "Waiting for an answer" has been shown it is kept for as long as leads
 * remain in the dialer, instead of stepping back to "Dialing" at each refill.
 */
export function screenStage(
  status: DialerStatus | "idle",
  progress: DialerProgress | null,
  nowMs: number,
  shownBefore: ScreenStage | null = null,
): ScreenStage {
  if (status === "starting") return "connecting_phone";
  if (status === "paused") return "paused";
  if (status === "on_call") return "on_call";
  if (!progress) return "unknown";
  if (progress.stage === "nothing_to_dial") return "nothing_to_dial";
  // "dialing", or a progress report from a moment before the status changed.
  const dialing = progress.stage === "dialing" || (progress.stage !== "loading_leads" && progress.leadsInDialer > 0);
  if (!dialing) return "loading_leads";
  if (shownBefore === "waiting_for_answer") return "waiting_for_answer";
  const since = progress.dialingSince ? Date.parse(progress.dialingSince) : NaN;
  if (!Number.isFinite(since)) return "dialing";
  return nowMs - since >= WAITING_FOR_ANSWER_AFTER_MS ? "waiting_for_answer" : "dialing";
}

/** When the stage on screen began (ms), if the backend knows it. */
export function stageStartedAt(stage: ScreenStage, progress: DialerProgress | null): number | null {
  if (!progress) return null;
  // `since` is when the session entered its current status: "starting" for
  // connecting the phone, "ready" for loading leads.
  const iso = stage === "connecting_phone" || stage === "loading_leads" ? progress.since : null;
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/**
 * The moment a slow stage is timed from (ms): never before this screen first
 * showed the stage. The backend's `since` can be older than the stage on
 * screen: it is when the session became ready, not when loading began, and the
 * screen can still hold the `since` of the status before. Timing from it showed
 * "something is stuck" when nothing was.
 */
export function slowStageClockStart(stage: ScreenStage, progress: DialerProgress | null, firstShownAtMs: number): number {
  return Math.max(stageStartedAt(stage, progress) ?? 0, firstShownAtMs);
}

/** Index of the stage in START_STEPS; -1 when the stepper does not apply. */
export function stepIndex(stage: ScreenStage): number {
  if (stage === "nothing_to_dial") return 1; // stuck at "Loading your leads"
  return START_STEPS.findIndex((s) => s.stage === stage);
}

export function stageTitle(stage: ScreenStage): string {
  switch (stage) {
    case "connecting_phone":
      return "Connecting your phone";
    case "loading_leads":
      return "Loading your leads";
    case "dialing":
      return "Dialing your leads";
    case "waiting_for_answer":
      return "Waiting for an answer";
    case "nothing_to_dial":
      return "Nothing to dial right now";
    case "paused":
      return "Paused";
    case "on_call":
      return "On a call";
    default:
      return "Waiting for the next call";
  }
}

export function stageText(stage: ScreenStage): string {
  switch (stage) {
    case "connecting_phone":
      return "Your browser phone is signing in to the dialer. This usually takes a few seconds.";
    case "loading_leads":
      return "Your phone is connected. The dialer is choosing your next leads; calls start as soon as they are in.";
    case "dialing":
      return "Your leads are in the dialer and it is calling them now.";
    case "waiting_for_answer":
      return "The dialer is calling your leads. When someone answers, their details open here automatically and you hear a chime. Calls nobody takes are logged for you.";
    case "nothing_to_dial":
      return "Your phone is connected, but the dialer has no lead it can call for you at the moment.";
    case "paused":
      return "No calls will come to you until you click Resume.";
    case "on_call":
      return "Opening the connected lead.";
    default:
      return "The dialer is calling your leads. When someone answers, their details open here automatically and you hear a chime. Calls nobody takes are logged for you.";
  }
}

// Longer than this in a stage is longer than normal.
const CONNECTING_SLOW_MS = 15_000;
const CONNECTING_STUCK_MS = 45_000;
const LOADING_SLOW_MS = 20_000;
const LOADING_STUCK_MS = 90_000;

/** What the agent can do when a stage takes much longer than normal; null while it is within the normal time. */
export function slowStageHint(stage: ScreenStage, elapsedMs: number | null): string | null {
  if (elapsedMs === null) return null;
  if (stage === "connecting_phone") {
    if (elapsedMs >= CONNECTING_STUCK_MS) {
      return "Your phone is still not connected. Click Stop, then Start dialing again. If your browser asks to use the microphone, choose Allow. If it happens again, reload the page and tell your manager.";
    }
    if (elapsedMs >= CONNECTING_SLOW_MS) {
      return "This is taking longer than usual. If your browser is asking to use the microphone, choose Allow: the phone cannot connect without it.";
    }
  }
  if (stage === "loading_leads") {
    if (elapsedMs >= LOADING_STUCK_MS) {
      return "No leads have arrived yet. Click Stop, then Start dialing again. If it happens again, tell your manager.";
    }
    if (elapsedMs >= LOADING_SLOW_MS) {
      return "Leads are sent to the dialer in rounds, up to a minute apart, so this can take a little while. Nothing for you to do.";
    }
  }
  return null;
}

const ZONE_NAME: Record<string, string> = { EST: "Eastern", CST: "Central", MST: "Mountain", PST: "Pacific" };

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "at 12:00 PM", "tomorrow at 9:00 AM" or "on Monday at 9:00 AM", in the agent's own time. */
function whenLocal(at: Date, now: Date, timeZone?: string): string {
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone }).format(at);
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(d);
  if (day(at) === day(now)) return `at ${time}`;
  if (day(at) === day(new Date(now.getTime() + 86_400_000))) return `tomorrow at ${time}`;
  return `on ${new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone }).format(at)} at ${time}`;
}

/**
 * One plain sentence (two at most) for the backend's reason code. Every code
 * the backend defines has its own; an unknown code gets a safe default.
 *
 * `timeZone` is for tests; the browser's own zone is used without it.
 */
export function describeNothingToDial(
  reason: NothingToDialReason,
  opts: { brand?: string; now?: Date; timeZone?: string } = {},
): string {
  const n = reason.numbers;
  const brand = opts.brand ? opts.brand.toUpperCase() : "this brand";
  switch (reason.code) {
    case "dialer_not_configured":
      return "The dialer is not set up on the server yet, so no calls can be made. Please tell your manager.";
    case "brand_off":
      return `Predictive dialing is switched off for ${brand}. A manager can switch it on in the dialer settings.`;
    case "daily_cap_reached": {
      const cap = n?.dailyCap ? ` of ${plural(n.dailyCap, "lead")}` : "";
      return `You have reached today's dialer limit${cap}. The dialer has more leads for you tomorrow. You can still call your Hot leads yourself.`;
    }
    case "safety_stop":
      return `The dialer has stopped for ${brand} until tomorrow to protect your phone numbers: too many calls today were dropped, very short or refused. Please tell your manager.`;
    case "brand_daily_limit":
      return `${brand} has made all its dialer calls for today. The dialer goes on tomorrow. You can still call your Hot leads yourself.`;
    case "no_caller_id":
      return "Every caller-ID number is resting or has reached its daily limit, so the dialer cannot place calls right now. Please tell your manager.";
    case "dialer_refused_leads":
      return "The dialer did not accept your leads just now. It tries again by itself in a moment. If this is still here after a few minutes, click Stop, then Start dialing again, and tell your manager.";
    case "outside_calling_hours": {
      const zone = reason.nextOpensZone ? ZONE_NAME[reason.nextOpensZone] : undefined;
      const at = reason.nextOpensAt ? new Date(reason.nextOpensAt) : null;
      const now = opts.now ?? new Date();
      const first = "Your remaining leads are outside calling hours where they are.";
      if (!at || Number.isNaN(at.getTime())) return `${first} Calls start again by themselves when calling hours open.`;
      const where = zone ? `Calling in ${zone} time` : "Calling";
      if (at.getTime() <= now.getTime()) return `${first} ${where} is about to open; calls start by themselves.`;
      return `${first} ${where} opens ${whenLocal(at, now, opts.timeZone)} your time.`;
    }
    case "leads_need_fixing": {
      const parts: string[] = [];
      if (n?.hasExtension) parts.push(`${plural(n.hasExtension, "has", "have")} an extension`);
      if (n?.badNumber) parts.push(`${plural(n.badNumber, "has", "have")} no valid 10-digit number`);
      if (n?.unknownTimezone) parts.push(`${plural(n.unknownTimezone, "has", "have")} no usable time zone`);
      const why = parts.length ? `: ${list(parts)}` : "";
      return `The dialer cannot call your remaining leads${why}. Call them yourself from the Calls page, or ask your manager to fix them.`;
    }
    case "leads_held_back": {
      const count = n?.heldBack ? plural(n.heldBack, "lead is", "leads are") : "leads are";
      return `Your remaining ${count} waiting their turn (a retry after a dropped call, or another lead from the same company is being called). They come back by themselves; nothing for you to do.`;
    }
    case "all_companies_called_today":
      return "There are no General leads left for the dialer today: every company on your list has already been called, or no General leads are assigned to you. You can still call your Hot leads yourself.";
    default:
      return "The dialer has no lead it can call for you right now. It keeps checking by itself. If this stays for a long time, tell your manager.";
  }
}
