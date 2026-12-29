import axios from "axios";

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").trim().replace(/\/+$/, "");
const RAW_MEDIA_BASE = (import.meta.env.VITE_MEDIA_BASE_URL || "").trim().replace(/\/+$/, "");
const RAW_WS_BASE = (import.meta.env.VITE_WS_BASE_URL || "").trim().replace(/\/+$/, "");

// Derive backend origin automatically when VITE_API_BASE_URL is a full URL (e.g. https://cricbid-backend.onrender.com/api)
function deriveOriginFromApi(apiUrl: string): string {
  if (!apiUrl.startsWith("http://") && !apiUrl.startsWith("https://")) return "";
  try {
    return new URL(apiUrl).origin;
  } catch {
    return "";
  }
}

const DERIVED_ORIGIN = deriveOriginFromApi(RAW_API_BASE);
export const API_BASE = RAW_API_BASE;
export const MEDIA_BASE = RAW_MEDIA_BASE || DERIVED_ORIGIN;

export const api = axios.create({
  baseURL: API_BASE,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("cricbid_token");
  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }
  return config;
});

// Free hosting puts the backend to sleep when idle; waking it takes 20-50 seconds.
const WAKE_RETRY_DELAYS_MS = [2000, 4000, 7000, 10000, 12000, 15000];

function isServerUnreachable(error: any): boolean {
  if (!error || error.code === "ERR_CANCELED") return false;
  const status = error.response?.status;
  if (status) return status === 502 || status === 503 || status === 504;
  return Boolean(error.isAxiosError);
}

// Only repeat requests that are safe to send twice. Bids, sales, registrations and other
// writes are never repeated: the first attempt may have been applied before the connection dropped.
function canRetry(config: any): boolean {
  const method = String(config?.method || "get").toLowerCase();
  const url = String(config?.url || "");
  // Exports are heavy to build, so a failed one must not be requested again automatically.
  if (config?.responseType === "blob") return false;
  if (method === "post") return /^\/auth\/(admin-)?login\/$/.test(url);
  // These two already have their own retry loops (useAuctionSocket, useAuth).
  return method === "get" && !/^\/auction\/[^/]+\/state\/$/.test(url) && url !== "/auth/me/";
}

api.interceptors.response.use(undefined, async (error) => {
  const config = error?.config;
  const attempt = config?.wakeAttempt ?? 0;
  if (
    !config ||
    !isServerUnreachable(error) ||
    !canRetry(config) ||
    !navigator.onLine ||
    attempt >= WAKE_RETRY_DELAYS_MS.length
  ) {
    throw error;
  }
  config.wakeAttempt = attempt + 1;
  await new Promise((resolve) => window.setTimeout(resolve, WAKE_RETRY_DELAYS_MS[attempt]));
  return api.request(config);
});

export function resolveApiUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${cleanPath}`;
}

export function resolveWsUrl(tournamentId: string | number): string {
  if (RAW_WS_BASE) {
    return `${RAW_WS_BASE}/auction/${tournamentId}/`;
  }
  if (DERIVED_ORIGIN) {
    const wsOrigin = DERIVED_ORIGIN.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
    return `${wsOrigin}/ws/auction/${tournamentId}/`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/auction/${tournamentId}/`;
}

export const CRICKET_PLAYER_FALLBACK =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e2ecfb"/><stop offset="100%" stop-color="#cbdcf7"/></linearGradient></defs><rect width="240" height="280" fill="url(#bg)"/><circle cx="120" cy="96" r="44" fill="#163d8a" opacity="0.88"/><path d="M46 258c8-56 44-86 74-86s66 30 74 86z" fill="#163d8a" opacity="0.88"/><circle cx="176" cy="186" r="18" fill="#d97706" stroke="#fff" stroke-width="3"/><path d="M166 176c6 8 14 14 20 20" stroke="#fff" stroke-width="2" fill="none"/></svg>`
  );

export const CRICKET_TEAM_FALLBACK =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#163d8a"/><stop offset="100%" stop-color="#0f2147"/></linearGradient></defs><circle cx="80" cy="80" r="76" fill="url(#g)" stroke="#e5b732" stroke-width="6"/><path d="M80 34l38 14v32c0 24-16 42-38 50-22-8-38-26-38-50V48z" fill="#1e40af" stroke="#facc15" stroke-width="4"/><circle cx="80" cy="78" r="14" fill="#facc15"/></svg>`
  );

export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed) return null;

  // Always serve bundled demo logos & player portraits from /demo-assets/ (works on Local, Vercel & Render with zero 404s)
  const demoMatch = trimmed.match(/(?:^|\/)demo\/(logos|players)\/([^/?#]+)/i);
  if (demoMatch) {
    return `/demo-assets/${demoMatch[1].toLowerCase()}/${demoMatch[2]}`;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:")) {
    return trimmed;
  }
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${MEDIA_BASE}${normalized}`;
}

export function formatPlayerSerial(code?: string | null, fallbackId?: number): string {
  const text = String(code || "").trim();
  const match = text.match(/(\d+)$/);
  if (match) {
    return String(parseInt(match[1], 10)).padStart(3, "0");
  }
  if (fallbackId != null && !Number.isNaN(Number(fallbackId))) {
    return String(Math.max(1, Number(fallbackId))).padStart(3, "0");
  }
  return text || "001";
}

export function formatCurrency(amount: number | string | null | undefined, symbol = "₹"): string {
  const num = Number(amount || 0);
  if (Number.isNaN(num)) return `${symbol}0`;
  const locale = symbol === "₹" ? "en-IN" : "en-US";
  return `${symbol}${Math.round(num).toLocaleString(locale)}`;
}

const activeDownloads = new Set<string>();

function showDownloadNotice(text: string): () => void {
  const el = document.createElement("div");
  el.setAttribute("role", "status");
  el.textContent = text;
  el.style.cssText =
    "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;max-width:90vw;" +
    "padding:12px 20px;border-radius:12px;background:#0f2147;color:#fff;font-size:14px;font-weight:600;" +
    "box-shadow:0 10px 30px rgba(15,33,71,.35)";
  document.body.appendChild(el);
  return () => el.remove();
}

/** Downloads an export. Repeated clicks while the same file is being prepared are ignored. */
export async function downloadApiFile(path: string, fallbackFilename: string): Promise<void> {
  if (activeDownloads.has(path)) return;
  activeDownloads.add(path);
  const hideNotice = showDownloadNotice("Preparing your download. This can take up to a minute...");
  try {
    await fetchAndSaveFile(path, fallbackFilename);
  } catch (err: any) {
    // Error details arrive as a Blob here; turn them back into JSON so the message can be shown
    if (err?.response?.data instanceof Blob) {
      const text = await err.response.data.text();
      try {
        err.response.data = JSON.parse(text);
      } catch {
        err.response.data = { detail: "The file could not be created. Please try again in a minute." };
      }
    }
    throw err;
  } finally {
    activeDownloads.delete(path);
    hideNotice();
  }
}

async function fetchAndSaveFile(path: string, fallbackFilename: string): Promise<void> {
  const res = await api.get(path, { responseType: "blob" });
  const disposition = (res.headers?.["content-disposition"] || "") as string;
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blob = new Blob([res.data], {
    type: String(res.headers?.["content-type"] || "application/pdf"),
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

export function extractErrorMessage(error: any, fallback = "Something went wrong."): string {
  if (isServerUnreachable(error)) {
    return navigator.onLine
      ? "Could not reach the server. It may be waking up (up to a minute). Check whether your last action went through before trying again."
      : "You are offline. Check your internet connection and try again.";
  }
  const data = error?.response?.data;
  if (!data) return error?.message || fallback;
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;
  if (Array.isArray(data.non_field_errors)) return data.non_field_errors.join(" ");
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    if (Array.isArray(val)) return `${firstKey}: ${val.join(" ")}`;
    if (typeof val === "string") return `${firstKey}: ${val}`;
  }
  return fallback;
}
