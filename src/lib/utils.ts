export const CURRENCY = "USD";

export function formatMoney(amount: number | string): string {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Midnight today in the visitor's own time zone, as an ISO string. */
export function getDayStartIso(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export function paymentLabel(method: string): string {
  if (method === "card") return "Card";
  if (method === "wallet") return "Apple / Google Pay";
  return "Cash";
}

/**
 * Serve Supabase-hosted images through this site's /sb proxy (see next.config.ts),
 * so photos still load on mobile networks that block *.supabase.co.
 */
export function viaProxy(url: string): string;
export function viaProxy(url: string | null | undefined): string | undefined;
export function viaProxy(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  return base && url.startsWith(base) ? "/sb" + url.slice(base.length) : url;
}
