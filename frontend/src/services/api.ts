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

export async function downloadApiFile(path: string, fallbackFilename: string): Promise<void> {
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
