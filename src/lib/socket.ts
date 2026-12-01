import { io, type Socket } from "socket.io-client";

const SOCKET_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/api$/, "") ??
  "";

export function createNamespacedSocket(namespace: string): Socket {
  return io(SOCKET_BASE + namespace, { autoConnect: false });
}

/**
 * A socket that proves who it is. The server checks the access token on
 * connect and puts the user in a private room, so events carrying lead details
 * reach only that user. The token is re-read on every (re)connect. `extra`
 * goes along in the handshake (e.g. the agentSlug whose page is open).
 */
export function createAuthedSocket(
  namespace: string,
  getToken: () => string | null,
  extra: Record<string, string> = {},
): Socket {
  return io(SOCKET_BASE + namespace, {
    autoConnect: false,
    auth: (cb) => cb({ ...extra, token: getToken() ?? "" }),
  });
}
