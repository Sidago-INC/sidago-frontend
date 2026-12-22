import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Loader2, Play, Square } from "lucide-react";
import clsx from "clsx";
import { Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { fetchAuthedBlob, saveBlob } from "@/lib/upload";
import { formatEasternDateTime } from "@/lib/est";
import {
  isPrivateAddress,
  recordingFileName,
  recordingPath,
  splitTranscript,
  transcriptPath,
  type CallRecordingInfo,
} from "@/lib/call-recording";

/**
 * The "Recording" cell of a call row, shared by every screen that lists calls.
 *
 * - Dialer recording (`hasDialerRecording`): a small player. The file sits on
 *   the dialer's private address, so it is fetched through the backend with the
 *   user's token and played from an object URL. The whole file is downloaded
 *   first, so seeking works without HTTP Range.
 * - MightyCall recording: the plain link each screen already showed (`mcLink`).
 * - A "Transcript" action next to a dialer recording.
 */

type Accent = "violet" | "indigo";

const ACCENT: Record<Accent, string> = {
  violet:
    "text-violet-600 hover:text-violet-500 dark:text-violet-400 dark:hover:text-violet-300",
  indigo:
    "text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300",
};

const ACTION =
  "inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline disabled:cursor-default disabled:opacity-60 disabled:hover:no-underline";

type Props = CallRecordingInfo & {
  callLogId: string;
  /** The screen's own link for a MightyCall recording, rendered as it is. */
  mcLink?: ReactNode;
  /** What the screen shows when the call has no recording at all. */
  empty?: ReactNode;
  accent?: Accent;
  className?: string;
};

export function CallRecording({
  callLogId,
  mcRecordingLink,
  hasDialerRecording,
  hasTranscript,
  mcLink,
  empty = null,
  accent = "violet",
  className,
}: Props) {
  if (hasDialerRecording) {
    return (
      <DialerRecording
        callLogId={callLogId}
        hasTranscript={Boolean(hasTranscript)}
        accent={accent}
        className={className}
      />
    );
  }

  // A backend older than `hasDialerRecording` put the dialer's private address
  // in this field. No browser can open it: show it as no recording.
  const link = mcRecordingLink && !isPrivateAddress(mcRecordingLink) ? mcLink : null;

  if (!link && !hasTranscript) return <>{empty}</>;

  return (
    <div
      className={clsx("inline-flex flex-wrap items-center gap-x-3 gap-y-1", className)}
      onClick={(e) => e.stopPropagation()}
    >
      {link}
      {hasTranscript ? (
        <TranscriptAction callLogId={callLogId} hasTranscript accent={accent} />
      ) : null}
    </div>
  );
}

// ── One recording at a time ─────────────────────────────────────────────────
// Starting a recording stops whichever player on the page had one going.
let stopActivePlayer: (() => void) | null = null;

type PlayerState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error" };

function isAbort(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === "AbortError";
}

/**
 * The recording through the backend. The route only takes the bearer token and
 * this fetch does not renew an expired one, so on a 401 one ordinary API call
 * (which does renew it) is made for the same call, then the fetch is repeated.
 */
async function loadRecording(callLogId: string, signal: AbortSignal): Promise<Blob> {
  let blob: Blob;
  try {
    blob = await fetchAuthedBlob(recordingPath(callLogId), signal);
  } catch (error) {
    if ((error as { status?: number } | null)?.status !== 401) throw error;
    await api.get(transcriptPath(callLogId));
    blob = await fetchAuthedBlob(recordingPath(callLogId), signal);
  }
  if (blob.size === 0) throw { status: 404, message: "Empty recording" };
  // The player decides by type; the dialer's web server may not send one.
  return blob.type.startsWith("audio/") ? blob : new Blob([blob], { type: "audio/mpeg" });
}

function DialerRecording({
  callLogId,
  hasTranscript,
  accent,
  className,
}: {
  callLogId: string;
  hasTranscript: boolean;
  accent: Accent;
  className?: string;
}) {
  const [state, setState] = useState<PlayerState>({ status: "idle" });
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const mountedRef = useRef(true);

  /** Cancels a download in flight and frees the audio held for playback. */
  const release = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    blobRef.current = null;
  }, []);

  const stop = useCallback(() => {
    release();
    if (stopActivePlayer === stop) stopActivePlayer = null;
    if (mountedRef.current) setState({ status: "idle" });
  }, [release]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      release();
      if (stopActivePlayer === stop) stopActivePlayer = null;
    };
  }, [release, stop]);

  const play = async () => {
    if (stopActivePlayer && stopActivePlayer !== stop) stopActivePlayer();
    release();
    stopActivePlayer = stop;

    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: "loading" });
    try {
      const blob = await loadRecording(callLogId, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      blobRef.current = blob;
      setState({ status: "ready", url });
    } catch (error) {
      if (isAbort(error) || controller.signal.aborted) return;
      if (stopActivePlayer === stop) stopActivePlayer = null;
      if (mountedRef.current) setState({ status: "error" });
    }
  };

  const download = async () => {
    setSaving(true);
    setSaveFailed(false);
    try {
      // Already downloaded for playback: save that copy.
      const blob = blobRef.current ?? (await loadRecording(callLogId, new AbortController().signal));
      saveBlob(blob, recordingFileName(callLogId));
    } catch {
      if (mountedRef.current) setSaveFailed(true);
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <div
      className={clsx("inline-flex max-w-full flex-col gap-1.5", className)}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
        {state.status === "ready" ? (
          <button
            type="button"
            onClick={stop}
            className={clsx(ACTION, ACCENT[accent])}
            aria-label="Stop and close the recording"
          >
            <Square className="h-3 w-3" aria-hidden="true" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void play()}
            disabled={state.status === "loading"}
            className={clsx(ACTION, ACCENT[accent])}
            aria-label="Play the call recording"
          >
            {state.status === "loading" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {state.status === "loading" ? "Loading…" : "Play"}
          </button>
        )}

        <TranscriptAction callLogId={callLogId} hasTranscript={hasTranscript} accent={accent} />

        <button
          type="button"
          onClick={() => void download()}
          disabled={saving}
          title="Download the recording"
          aria-label="Download the call recording"
          className={clsx(ACTION, "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200")}
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {state.status === "ready" ? (
        <audio
          controls
          autoPlay
          src={state.url}
          className="h-8 w-60 max-w-full"
          onError={() => {
            release();
            if (stopActivePlayer === stop) stopActivePlayer = null;
            setState({ status: "error" });
          }}
        />
      ) : null}

      {state.status === "error" || saveFailed ? (
        <span role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          Recording not available
        </span>
      ) : null}
    </div>
  );
}

// ── Transcript ──────────────────────────────────────────────────────────────

type TranscriptResponse = {
  ok: boolean;
  transcript: { text: string; provider: string; createdAt: string } | null;
};

function TranscriptAction({
  callLogId,
  hasTranscript,
  accent,
}: {
  callLogId: string;
  hasTranscript: boolean;
  accent: Accent;
}) {
  const [open, setOpen] = useState(false);
  // The modal is only mounted once asked for: a list has one of these per row.
  const [everOpened, setEverOpened] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setEverOpened(true);
          setOpen(true);
        }}
        title={hasTranscript ? "Read the transcript" : "No transcript yet"}
        className={clsx(
          ACTION,
          hasTranscript
            ? ACCENT[accent]
            : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
        )}
      >
        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
        Transcript
      </button>
      {everOpened ? <TranscriptModal callLogId={callLogId} isOpen={open} onClose={close} /> : null}
    </>
  );
}

function TranscriptModal({
  callLogId,
  isOpen,
  onClose,
}: {
  callLogId: string;
  isOpen: boolean;
  onClose: () => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["call-transcript", callLogId],
    queryFn: async () => (await api.get(transcriptPath(callLogId))) as TranscriptResponse,
    enabled: isOpen,
    retry: false,
  });

  const transcript = data?.transcript ?? null;
  const blocks = splitTranscript(transcript?.text);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Call transcript"
      description={
        transcript && blocks.length > 0
          ? `Written automatically on ${formatEasternDateTime(transcript.createdAt)}. It can contain mistakes.`
          : undefined
      }
      icon={<FileText size={18} />}
    >
      {isLoading ? (
        <p className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading…
        </p>
      ) : isError ? (
        <p role="alert" className="text-rose-600 dark:text-rose-400">
          The transcript could not be loaded.
        </p>
      ) : blocks.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">No transcript yet</p>
      ) : (
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {blocks.map((block, index) => (
            <section key={index}>
              {block.label ? (
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {block.label}
                </h4>
              ) : null}
              <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-700 dark:text-slate-200">
                {block.text}
              </p>
            </section>
          ))}
        </div>
      )}
    </Modal>
  );
}
