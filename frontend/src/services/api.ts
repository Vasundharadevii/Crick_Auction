import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";
const MEDIA_BASE = import.meta.env.VITE_MEDIA_BASE_URL || "";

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

export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${MEDIA_BASE}${normalized}`;
}

export function formatCurrency(amount: number | string | null | undefined, symbol = "₹"): string {
  const num = Number(amount || 0);
  if (Number.isNaN(num)) return `${symbol}0`;
  const locale = symbol === "₹" ? "en-IN" : "en-US";
  return `${symbol}${Math.round(num).toLocaleString(locale)}`;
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
