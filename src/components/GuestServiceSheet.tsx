"use client";

import { useState } from "react";
import {
  Bell,
  Receipt,
  Wifi,
  Star,
  X,
  Loader2,
  Check,
  Copy,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export type GuestService = "waiter" | "bill" | "wifi" | "review";

function friendlyError(message: string | undefined, code?: string) {
  if (code === "ALREADY_REVIEWED") return "You've already reviewed this order — thank you!";
  if (code === "TOO_MANY_REVIEWS") return "Thanks! We've received enough reviews from this table for now.";
  if (code === "RESTAURANT_CLOSED") return "The restaurant is closed right now.";
  if (code === "TABLE_NOT_FOUND") return "This table QR is no longer active. Please ask staff.";
  if (message && /could not find the function|schema cache/i.test(message)) {
    return "This feature isn't switched on yet. Please wave to a staff member.";
  }
  return message || "Something went wrong. Please try again.";
}

/** Sends a waiter/bill request. Returns null on success or an error string. */
export async function sendServiceRequest(
  slug: string,
  tableToken: string,
  type: "waiter" | "bill"
): Promise<string | null> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("create_service_request", {
      p_slug: slug,
      p_table_token: tableToken,
      p_type: type,
    });
    if (error) return friendlyError(error.message);
    if (data?.error) return friendlyError(undefined, data.error);
    return null;
  } catch (err) {
    return friendlyError(err instanceof Error ? err.message : undefined);
  }
}

export function ReviewForm({
  slug,
  tableToken,
  orderId,
  onDone,
  compact = false,
}: {
  slug: string;
  tableToken: string;
  orderId?: string | null;
  onDone?: () => void;
  compact?: boolean;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const LABELS = ["", "Poor", "Fair", "Good", "Great", "Excellent!"];
  const shown = hover || rating;

  async function submit() {
    if (!rating || sending) return;
    setSending(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("submit_review", {
        p_slug: slug,
        p_table_token: tableToken,
        p_order_id: orderId ?? null,
        p_rating: rating,
        p_comment: comment,
      });
      if (rpcError) {
        setError(friendlyError(rpcError.message));
      } else if (data?.error) {
        if (data.error === "ALREADY_REVIEWED") {
          setSent(true);
        } else {
          setError(friendlyError(undefined, data.error));
        }
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(friendlyError(err instanceof Error ? err.message : undefined));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className={`text-center ${compact ? "py-2" : "py-6"}`}>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white">
          <Check className="h-7 w-7" strokeWidth={3} />
        </div>
        <p className="mt-3 text-base font-extrabold">Thank you for your feedback!</p>
        <p className="mt-1 text-xs text-slate-500">It goes straight to the restaurant owner.</p>
        {onDone && (
          <button
            onClick={onDone}
            className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            Close
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-center gap-1.5" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            onMouseEnter={() => setHover(n)}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className="p-1 transition active:scale-90"
          >
            <Star
              className={`h-9 w-9 transition ${
                n <= shown ? "fill-orange-400 text-orange-400" : "text-slate-300"
              }`}
            />
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-center text-sm font-bold text-slate-700">
        {LABELS[shown]}
      </p>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={compact ? 2 : 3}
        placeholder="Tell us what you loved, or what we can do better (optional)"
        className="mt-3 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base outline-none transition focus:border-orange-400 focus:bg-white sm:text-sm"
      />

      {error && (
        <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={!rating || sending}
        onClick={submit}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {sending && <Loader2 className="h-4 w-4 animate-spin" />}
        {sending ? "Sending..." : "Submit Review"}
      </button>
    </div>
  );
}

export default function GuestServiceSheet({
  service,
  onClose,
  slug,
  tableToken,
  tableLabel,
  wifiName,
  wifiPassword,
  lastOrderId,
  requestedAt,
  onRequested,
}: {
  service: GuestService;
  onClose: () => void;
  slug: string;
  tableToken: string;
  tableLabel: string;
  wifiName?: string | null;
  wifiPassword?: string | null;
  lastOrderId?: string | null;
  requestedAt?: number | null;
  onRequested?: (type: "waiter" | "bill") => void;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function request(type: "waiter" | "bill") {
    setSending(true);
    setError(null);
    const err = await sendServiceRequest(slug, tableToken, type);
    setSending(false);
    if (err) {
      setError(err);
      return;
    }
    onRequested?.(type);
  }

  async function copyPassword() {
    if (!wifiPassword) return;
    try {
      await navigator.clipboard.writeText(wifiPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked; the password is visible anyway
    }
  }

  const META: Record<GuestService, { title: string; sub: string; icon: React.ReactNode }> = {
    waiter: {
      title: "Need a waiter?",
      sub: `One tap and staff will come to ${tableLabel}.`,
      icon: <Bell className="h-5 w-5" />,
    },
    bill: {
      title: "Request the bill",
      sub: `Staff will bring the bill to ${tableLabel}.`,
      icon: <Receipt className="h-5 w-5" />,
    },
    wifi: {
      title: "Free WiFi",
      sub: "Connect while you wait for your food.",
      icon: <Wifi className="h-5 w-5" />,
    },
    review: {
      title: "Rate your visit",
      sub: "How was the food and service today?",
      icon: <Star className="h-5 w-5" />,
    },
  };
  const meta = META[service];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto -mt-2 mb-3 h-1.5 w-12 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
              {meta.icon}
            </span>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">{meta.title}</h2>
              <p className="text-xs text-slate-500">{meta.sub}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5">
          {(service === "waiter" || service === "bill") &&
            (requestedAt ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-6 w-6" strokeWidth={3} />
                </div>
                <p className="mt-2.5 text-sm font-extrabold text-emerald-900">
                  {service === "waiter" ? "A waiter is on the way" : "Your bill is on the way"}
                </p>
                <p className="mt-0.5 text-xs text-emerald-800/80">
                  Staff can see your request on their screen right now.
                </p>
              </div>
            ) : (
              <>
                {error && (
                  <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => request(service)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-900/20 transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : service === "waiter" ? (
                    <Bell className="h-4 w-4" />
                  ) : (
                    <Receipt className="h-4 w-4" />
                  )}
                  {sending
                    ? "Sending..."
                    : service === "waiter"
                    ? "Request Waiter"
                    : "Request Bill"}
                </button>
              </>
            ))}

          {service === "wifi" && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Network
                </p>
                <p className="mt-0.5 text-base font-extrabold">{wifiName}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Password
                </p>
                {wifiPassword ? (
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="truncate text-base font-extrabold">{wifiPassword}</code>
                    <button
                      type="button"
                      onClick={copyPassword}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                        copied
                          ? "bg-emerald-500 text-white"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                ) : (
                  <p className="mt-0.5 text-sm font-semibold text-slate-600">
                    Open network — no password needed
                  </p>
                )}
              </div>
            </div>
          )}

          {service === "review" && (
            <ReviewForm
              slug={slug}
              tableToken={tableToken}
              orderId={lastOrderId}
              onDone={onClose}
            />
          )}
        </div>
      </div>
    </div>
  );
}
