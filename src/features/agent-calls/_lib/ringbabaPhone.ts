// RingBABA's browser phone: a hidden frame that takes the calls and plays the
// sound (CTI.phone in their panel docs). The page keeps its own buttons, which
// go through Sidago's backend, so all this does is sign the phone in, report
// when it is ready, and take it away again.

const SCRIPT = "https://app.ringbaba.com/embed/v1.js";

export type Phone = {
  on: (event: string, fn: (payload: { code?: string; message?: string }) => void) => void;
  /** Rejects when the phone cannot start. A phone that never answers is reported only here, not as an "error" event. */
  ready: Promise<unknown>;
  destroy: () => void;
};
export type Cti = { phone: (options: { token: () => Promise<string>; title?: string }) => Phone };

const MESSAGES: Record<string, string> = {
  origin_not_allowed: "RingBABA does not allow this page yet. A manager must add its address in RingBABA, under Agent panel in your own pages.",
  not_an_agent: "Your RingBABA account is not an agent account. Please tell your manager.",
  tenant_paused: "The RingBABA account is paused, so no calls can be made. Please tell your manager.",
};

export function phoneErrorMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || "Your phone could not connect. Click Stop, then Start dialing again. If it happens again, tell your manager.";
}

let script: Promise<Cti> | null = null;

function loadScript(): Promise<Cti> {
  script ??= new Promise<Cti>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.async = true;
    el.onload = () => {
      const cti = (window as unknown as { CTI?: Cti }).CTI;
      if (cti) resolve(cti);
      else reject(new Error("RingBABA's script did not start"));
    };
    el.onerror = () => {
      el.remove();
      reject(new Error("RingBABA's script could not be loaded"));
    };
    document.head.append(el);
  }).catch((err) => {
    script = null; // the next Start tries again
    throw err;
  });
  return script;
}

/** Opens the phone; the returned function closes it. Nothing is reported after that. */
export function openPhone(
  opts: { token: () => Promise<string>; onReady: () => void; onError: (message: string) => void },
  load: () => Promise<Cti> = loadScript,
): () => void {
  let closed = false;
  let phone: Phone | null = null;
  load()
    .then((cti) => {
      if (closed) return;
      phone = cti.phone({ token: opts.token, title: "Phone" });
      phone.on("ready", () => {
        if (!closed) opts.onReady();
      });
      phone.ready.catch((e: { code?: string } | undefined) => {
        if (!closed) opts.onError(phoneErrorMessage(e?.code));
      });
      phone.on("error", (e) => {
        if (!closed) opts.onError(phoneErrorMessage(e?.code));
      });
    })
    .catch(() => {
      if (!closed) opts.onError(phoneErrorMessage(undefined));
    });
  return () => {
    closed = true;
    phone?.destroy();
  };
}

// The tab that started dialing keeps the phone, also after a refresh.
const key = (agentSlug: string) => `sidago:dialer-phone:${agentSlug}`;
export const rememberPhone = (agentSlug: string): void => sessionStorage.setItem(key(agentSlug), "1");
export const forgetPhone = (agentSlug: string): void => sessionStorage.removeItem(key(agentSlug));
export const phoneBelongsHere = (agentSlug: string): boolean => sessionStorage.getItem(key(agentSlug)) === "1";
