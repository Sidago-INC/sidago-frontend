import type { AnswerManyReply, AutomaticResult, FeedBrandReport, SimResultReply } from "./dialerApi";

// Plain-language feedback for the dialer bar, so a tester (or agent) always
// knows what just happened and what to do next.

export const SKIP_REASON: Record<string, string> = {
  outside_window: "outside calling hours in the lead's own time zone",
  cooling_down: "waiting out the pause after an abandoned call",
  company_already_in_dialer: "another lead from the same company is already in the dialer",
  daily_cap_reached: "you have reached today's lead limit for the dialer",
  company_held_for_retry: "the company is held for an abandoned-call retry",
  already_in_dialer: "already in the dialer",
  not_general: "not a General lead (Hot, Fix, DNC and others stay on manual dialling)",
  has_extension: "the number has an extension",
  undialable_number: "no 10-digit phone number",
  no_caller_id: "every caller-ID number is resting or at its daily limit",
  duplicate: "already being dialled",
  agent_stopped: "the agent stopped dialing while it was being sent (taken back)",
  no_open_timezone: "no time zone is inside calling hours right now",
  window_closing_soon: "calling hours are about to close in the lead's time zone",
  send_failed_recently: "the dialer refused it a moment ago; it is tried again shortly",
};

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** After "Fill the dialer now" (or the minute tick). */
export function describeFeed(report: FeedBrandReport | undefined, waiting: number | null): string {
  if (!report) return "Dialing is not switched on for this brand, so nothing was sent.";
  if (report.readyAgents === 0) {
    return "Nothing was sent: no agent on this brand is waiting for a call (paused or on a call?).";
  }
  const parts: string[] = [];
  if (report.pushed > 0) {
    parts.push(`${report.batchNo ? `Batch #${report.batchNo}: sent` : "Sent"} ${plural(report.pushed, "lead")} to the dialer (one per company).`);
  }
  if (report.removed > 0) parts.push(`Took back ${plural(report.removed, "lead")} that may no longer be called.`);
  if (report.failed > 0) parts.push(`${plural(report.failed, "lead")} could not be sent (see the server log).`);
  const inDialer = waiting ?? report.open + report.pushed;
  if (report.pushed === 0 && inDialer > 0) {
    parts.push(`Nothing new was needed: ${plural(inDialer, "lead is", "leads are")} already waiting (the dialer holds ${report.target} for ${plural(report.readyAgents, "agent")}).`);
  } else if (report.pushed === 0) {
    const reasons = Object.entries(report.skipped)
      .filter(([, n]) => n > 0)
      .map(([why, n]) => `${n} ${SKIP_REASON[why] ?? why}`);
    parts.push(
      reasons.length
        ? `No lead could be sent. Skipped: ${reasons.join("; ")}.`
        : "No lead could be sent: the queue has no General leads right now.",
    );
  }
  if (inDialer > 0) parts.push(`Next: "A person answers", or play out a call nobody takes.`);
  return parts.join(" ");
}

const RESULT_TEXT: Record<string, string> = {
  NA: "Nobody answered",
  B: "The line was busy",
  DC: "The number is disconnected",
  AL: "A machine answered and the voicemail was played",
  AA: "A machine answered but no message was played",
  DROP: "The person answered but no agent was free (abandoned call)",
  PDROP: "The call failed on the phone network",
};

const VOICEMAIL_TEXT: Record<string, string> = {
  played: "voicemail played in full",
  cut_off: "the machine hung up part way through the voicemail",
  not_started: "no voicemail was played",
  skipped_cap: "no voicemail: this contact already got the maximum",
  skipped_no_recording: "no voicemail: no approved recording for this brand",
};

/** After a simulated no-agent result. */
export function describeSimResult(r: SimResultReply): string {
  const who = r.leadName ? `${r.leadName} (${r.phone})` : (r.phone ?? "the next lead");
  const what = RESULT_TEXT[r.status] ?? r.status;
  let logged: string;
  switch (r.outcome) {
    case "abandoned":
      logged = "Logged as abandoned, with no penalty. The lead goes first again after its cooldown, from a different caller ID.";
      break;
    case "failed":
      logged = "Logged as failed, with no penalty. The lead can be dialled again.";
      break;
    default:
      logged = r.resultCode
        ? `Logged as "${r.resultCode}" with the same rules as a manual call.`
        : `Result: ${r.outcome}.`;
  }
  const vm = r.voicemailStatus ? ` (${VOICEMAIL_TEXT[r.voicemailStatus] ?? r.voicemailStatus})` : "";
  return `${what}: ${who}. ${logged}${vm}`;
}

/** After "Two people answer at once". */
export function describeAnswerMany(r: AnswerManyReply): string {
  const parts = r.outcomes.map((o) => {
    const who = o.leadName ?? o.phone ?? "a lead";
    if (o.outcome === "connected") return o.toThisAgent ? `${who} was connected to you` : `${who} went to another free agent`;
    return `${who} had no free agent and was dropped (logged as abandoned, no penalty, retried first later)`;
  });
  return `${r.outcomes.length} people answered at the same moment: ${parts.join("; ")}.`;
}

/** Short label for a call nobody took, as the agent sees it in the activity list. */
export function automaticResultLabel(r: AutomaticResult): { text: string; tone: "grey" | "amber" | "red" | "blue" } {
  if (r.dialResult === "abandoned") return { text: "Answered, no agent free: retried first later", tone: "amber" };
  if (r.dialResult === "failed") return { text: "Network failure: will be dialled again", tone: "grey" };
  if (r.dialResult === "invalid") return { text: "Bad number", tone: "red" };
  if (r.dialResult === "busy") return { text: "Busy (logged as No Answer)", tone: "grey" };
  if (r.dialResult === "machine") {
    const vm = r.voicemailStatus ? VOICEMAIL_TEXT[r.voicemailStatus] ?? r.voicemailStatus : "machine";
    return { text: `Machine: ${vm}`, tone: "blue" };
  }
  return { text: r.resultCode ?? "No answer", tone: "grey" };
}
