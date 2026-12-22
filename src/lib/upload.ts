import { tokenService } from "./token";

const BASE_URL = import.meta.env.VITE_API_URL;

/**
 * multipart/form-data POST with the access token. `api.ts` always sends JSON,
 * so file uploads go through here (bulk import has its own older copy).
 */
export async function postMultipart<T>(url: string, form: FormData): Promise<T> {
  await tokenService.waitForInit();
  const token = tokenService.getAccessToken();
  const res = await fetch(`${BASE_URL}${url}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
    credentials: "include",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (body as { error?: string; message?: string | string[] }).error ?? (body as { message?: string | string[] }).message;
    throw { status: res.status, message: message ?? `Upload failed (HTTP ${res.status})` };
  }
  return body as T;
}

/**
 * GET a binary file with the access token and return it, for a caller that
 * plays or saves it itself. `signal` cancels the download.
 */
export async function fetchAuthedBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  await tokenService.waitForInit();
  const token = tokenService.getAccessToken();
  const res = await fetch(`${BASE_URL}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: "include",
    signal,
  });
  if (!res.ok) throw { status: res.status, message: `Download failed (HTTP ${res.status})` };
  return res.blob();
}

/** Hand a file already in memory to the browser as a download. */
export function saveBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

/** GET a binary file with the access token and hand it to the browser as a download. */
export async function downloadAuthed(url: string, fileName: string): Promise<void> {
  await tokenService.waitForInit();
  const token = tokenService.getAccessToken();
  const res = await fetch(`${BASE_URL}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: "include",
  });
  if (!res.ok) throw { status: res.status, message: `Download failed (HTTP ${res.status})` };
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}
