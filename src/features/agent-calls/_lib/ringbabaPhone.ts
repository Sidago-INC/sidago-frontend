// RingBABA's browser phone: a hidden frame that takes the calls and plays the
// sound (CTI.phone in their panel docs). The page keeps its own buttons, which
// go through Sidago's backend, so all this does is sign the phone in, report
// when it is ready, and take it away again.

import type { PhoneCall } from "./earlyCall.ts";

const SCRIPT = "https://app.ringbaba.com/embed/v1.js";
const SCRIPT_MS = 8_000;
// How often a phone that never answers is opened anew.
const PHONE_TRIES = 4;
// A phone asks for its sign-in 3 to 5 seconds after it is opened. When its page
// gets stuck it never does, and RingBABA says so only after 60 seconds.
const PHONE_WAITS = { asks: 12_000, ready: 20_000 };

export type Phone = {
  on: (event: string, fn: (payload: { code?: string; message?: string; call?: PhoneCall }) => void) => void;
  /** Rejects when the phone cannot start. A phone that never answers is reported only here, not as an "error" event. */
  ready: Promise<unknown>;
  destroy: () => void;
};
export type Cti = { phone: (options: { token: () => Promise<string>; title?: string }) => Phone };

const MESSAGES: Record<string, string> = {
  origin_not_allowed: "RingBABA does not allow this page yet. A manager must add its address in RingBABA, under Agent panel in your own pages.",
  not_an_agent: "Your RingBABA account is not an agent account. Please tell your manager.",
  tenant_paused: "The RingBABA account is paused, so no calls can be made. Please tell your manager.",
  signed_out: "Your phone was signed out, so no calls can reach you. This happens when you sign in to RingBABA somewhere else. Click Stop, then Start dialing again.",
  seats_full: "All of the company's RingBABA seats are in use. Please tell your manager.",
};

export function phoneErrorMessage(code: string | undefined): string {
  if (code && MESSAGES[code]) return MESSAGES[code];
  return `Your phone could not connect. Click Stop, then Start dialing again. If it happens again, tell your manager${code ? ` this code: ${code}` : ""}.`;
}

/** A connection that drops for a moment should not cost the agent a click: up to six tries, 1 to 5 seconds apart. */
export async function upToSixTimes<T>(work: () => Promise<T>, pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      if (attempt >= 6) throw err;
      await pause(attempt * 1000);
    }
  }
}

let script: Promise<Cti> | null = null;

function addScript(): Promise<Cti> {
  return new Promise<Cti>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.async = true;
    // A dropped connection can hang for half a minute before the browser says so.
    const late = setTimeout(() => {
      el.remove();
      reject(new Error("RingBABA's script took too long"));
    }, SCRIPT_MS);
    el.onload = () => {
      clearTimeout(late);
      const cti = (window as unknown as { CTI?: Cti }).CTI;
      if (cti) resolve(cti);
      else reject(new Error("RingBABA's script did not start"));
    };
    el.onerror = () => {
      clearTimeout(late);
      el.remove();
      reject(new Error("RingBABA's script could not be loaded"));
    };
    document.head.append(el);
  });
}

function loadScript(): Promise<Cti> {
  script ??= upToSixTimes(addScript).catch((err) => {
    script = null; // the next Start tries again
    throw err;
  });
  return script;
}

/** Opens the phone; the returned function closes it. Nothing is reported after that. */
export function openPhone(
  opts: {
    token: () => Promise<string>;
    onReady: () => void;
    onError: (message: string) => void;
    /** Someone is on the line now, long before the server says so. */
    onConnected?: (call: PhoneCall) => void;
    onEnded?: (call: PhoneCall) => void;
  },
  load: () => Promise<Cti> = loadScript,
  waits = PHONE_WAITS,
): () => void {
  let closed = false;
  let phone: Phone | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = (cti: Cti, attempt: number) => {
    let mine: Phone | null = null;
    let isReady = false;
    const live = () => !closed && mine !== null && phone === mine;
    // Its page got stuck on a dropped connection: take it away and open it again.
    const stuck = () => {
      if (!live()) return;
      clearTimeout(timer);
      if (attempt >= PHONE_TRIES) return opts.onError(phoneErrorMessage("timeout"));
      phone = null;
      mine?.destroy();
      open(cti, attempt + 1);
    };
    const giveIt = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(stuck, ms);
    };
    mine = cti.phone({
      token: () => {
        if (live() && !isReady) giveIt(waits.ready);
        return opts.token();
      },
      title: "Phone",
    });
    phone = mine;
    giveIt(waits.asks);
    mine.on("ready", () => {
      if (!live()) return;
      isReady = true;
      clearTimeout(timer);
      opts.onReady();
    });
    mine.ready.catch((e: { code?: string } | undefined) => {
      if (!live()) return;
      if (e?.code === "timeout") return stuck();
      clearTimeout(timer);
      opts.onError(phoneErrorMessage(e?.code));
    });
    mine.on("call.connected", (e) => {
      if (live() && e?.call) opts.onConnected?.(e.call);
    });
    mine.on("call.ended", (e) => {
      if (live() && e?.call) opts.onEnded?.(e.call);
    });
    mine.on("error", (e) => {
      if (!live()) return;
      clearTimeout(timer);
      opts.onError(phoneErrorMessage(e?.code));
    });
  };
  load()
    .then((cti) => {
      if (!closed) open(cti, 1);
    })
    .catch(() => {
      if (!closed) opts.onError(phoneErrorMessage(undefined));
    });
  return () => {
    closed = true;
    clearTimeout(timer);
    phone?.destroy();
  };
}

// The tab that started dialing keeps the phone, also after a refresh.
const key = (agentSlug: string) => `sidago:dialer-phone:${agentSlug}`;
export const rememberPhone = (agentSlug: string): void => sessionStorage.setItem(key(agentSlug), "1");
export const forgetPhone = (agentSlug: string): void => sessionStorage.removeItem(key(agentSlug));
export const phoneBelongsHere = (agentSlug: string): boolean => sessionStorage.getItem(key(agentSlug)) === "1";
