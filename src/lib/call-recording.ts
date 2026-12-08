// What a call row tells the screens about its recording, and the small pure
// helpers around it. No imports: the tests run this file with `node --test`.
//
// A dialer recording lives on the dialer's private address, which a browser
// can never open, so the API sends only the fact (`hasDialerRecording`) and the
// CRM plays it through the backend. A MightyCall recording is a public link.

export type CallRecordingInfo = {
  /** MightyCall recording: a public URL, opened as a plain link. */
  mcRecordingLink: string | null;
  /** A dialer recording exists. Absent on a backend older than this field. */
  hasDialerRecording?: boolean;
  /** A transcript exists. Absent on a backend older than this field. */
  hasTranscript?: boolean;
};

/** Backend route that streams a dialer recording (needs the bearer token). */
export function recordingPath(callLogId: string): string {
  return `/dialer/recordings/${encodeURIComponent(callLogId)}`;
}

/** Backend route that returns a call's transcript. */
export function transcriptPath(callLogId: string): string {
  return `/dialer/transcripts/${encodeURIComponent(callLogId)}`;
}

export function recordingFileName(callLogId: string): string {
  return `call-recording-${callLogId}.mp3`;
}

/** Text for the "Recording" column of an exported sheet. */
export const DIALER_RECORDING_EXPORT_LABEL = "Dialer recording (play it in the CRM)";

/**
 * The exported "Recording" cell. A dialer recording has no address a reader of
 * the sheet could open, so the sheet says where to play it instead. A link to a
 * private network address is never written, whatever field it arrives in.
 */
export function recordingExportValue(row: CallRecordingInfo): string {
  if (row.hasDialerRecording) return DIALER_RECORDING_EXPORT_LABEL;
  const link = row.mcRecordingLink?.trim() ?? "";
  return link && !isPrivateAddress(link) ? link : "";
}

/** True for a URL whose host is a private or local network address. */
export function isPrivateAddress(url: string): boolean {
  const host = url
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^[^/@]*@/, "")
    .split(/[/:?#]/)[0]
    .toLowerCase();
  if (host === "localhost") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

export type TranscriptBlock = {
  /** "Channel 1", "Channel 2"…; null for text that carries no channel mark. */
  label: string | null;
  text: string;
};

/**
 * Splits a stored transcript into its `[Channel N]` blocks. A one-channel
 * transcript has no marks and comes back as a single unlabelled block.
 */
export function splitTranscript(text: string | null | undefined): TranscriptBlock[] {
  const source = (text ?? "").trim();
  if (!source) return [];

  const blocks: TranscriptBlock[] = [];
  const mark = /\[Channel\s+(\d+)\]/gi;
  let label: string | null = null;
  let from = 0;
  const push = (to: number) => {
    const body = source.slice(from, to).trim();
    if (body) blocks.push({ label, text: body });
  };

  for (let m = mark.exec(source); m; m = mark.exec(source)) {
    push(m.index);
    label = `Channel ${m[1]}`;
    from = m.index + m[0].length;
  }
  push(source.length);
  return blocks;
}
