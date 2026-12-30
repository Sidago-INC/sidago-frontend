import type { VoicemailOption } from "./dialerApi";

type Option = Pick<VoicemailOption, "canLeave" | "recording" | "reason">;

const WHY_NOT: Record<NonNullable<VoicemailOption["reason"]>, string> = {
  cap: "This contact has had enough voicemails, so this only hangs up.",
  no_recording: "There is no recording for this lead, so this only hangs up.",
  no_number: "Voicemails are not set up for you yet, so this only hangs up.",
};

/** The button's words. Before the server has answered it is "Leave voicemail". */
export function voicemailButton(option: Option | null): { label: string; title: string; leaves: boolean } {
  if (option && !option.canLeave) {
    return {
      label: "Skip voicemail",
      title: `${option.reason ? WHY_NOT[option.reason] : "This only hangs up."} The call is saved as No Answer.`,
      leaves: false,
    };
  }
  return {
    label: "Leave voicemail",
    title: `Reached a voicemail? Click after the beep. ${option?.recording ? `Your recording "${option.recording}"` : "Your recording"} is left and you are free for the next call.`,
    leaves: true,
  };
}

export function voicemailNotice(res: { left: boolean; recording: string | null }): string {
  return res.left
    ? `Voicemail left${res.recording ? ` (${res.recording})` : ""} and saved. You are free for the next call.`
    : "Hung up without a voicemail and saved as No Answer. You are free for the next call.";
}
