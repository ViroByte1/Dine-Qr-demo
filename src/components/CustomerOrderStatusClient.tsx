"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Flame,
  BellRing,
  XCircle,
  RefreshCw,
  ArrowLeft,
  Receipt,
  Plus,
  Timer,
  UtensilsCrossed,
  Bell,
  Star,
  Loader2,
} from "lucide-react";
import { ReviewForm, sendServiceRequest } from "@/components/GuestServiceSheet";
import { createClient } from "@/lib/supabase/client";
import OrderReceiptModal from "@/components/OrderReceiptModal";
import { formatTime, formatMoney, paymentLabel } from "@/lib/utils";
import type { OrderStatus } from "@/types/database";

interface OrderStatusData {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
  total: number;
  created_at: string;
  restaurant_name: string;
  table_label: string;
  items: {
    id: string;
    name: string;
    price: number;
    quantity: number;
    note: string | null;
  }[];
}

const STEPS: { key: OrderStatus; label: string; hint: string }[] = [
  { key: "new", label: "Order received", hint: "Sent to the kitchen" },
  { key: "preparing", label: "Preparing", hint: "The chef is cooking your food" },
  { key: "ready", label: "Ready", hint: "On its way to your table" },
  { key: "completed", label: "Served", hint: "Enjoy your meal!" },
];

const HEADLINE: Record<OrderStatus, { title: string; icon: React.ReactNode }> = {
  new: { title: "Order Confirmed", icon: <Check className="h-9 w-9" strokeWidth={3} /> },
  preparing: { title: "Being Prepared", icon: <Flame className="h-9 w-9" /> },
  ready: { title: "Ready to Serve", icon: <BellRing className="h-9 w-9" /> },
  completed: { title: "Enjoy Your Meal", icon: <UtensilsCrossed className="h-9 w-9" /> },
  rejected: { title: "Order Rejected", icon: <XCircle className="h-9 w-9" /> },
  cancelled: { title: "Order Cancelled", icon: <XCircle className="h-9 w-9" /> },
};

// Rough kitchen estimate shown to guests; progress also follows the live status.
const ESTIMATE_MIN = 15;
const ESTIMATE_MAX = 20;

function progressFor(status: OrderStatus, elapsedMin: number) {
  const byTime = Math.min(1, elapsedMin / ESTIMATE_MAX);
  if (status === "new") return Math.max(0.08, Math.min(byTime, 0.3));
  if (status === "preparing") return Math.max(0.35, Math.min(byTime, 0.9));
  return 1;
}

export default function CustomerOrderStatusClient({
  initialOrder,
  menuUrl,
  restaurantSlug,
  tableToken,
}: {
  initialOrder: OrderStatusData;
  menuUrl: string;
  restaurantSlug: string;
  tableToken: string;
}) {
  const [order, setOrder] = useState<OrderStatusData>(initialOrder);
  const [refreshing, setRefreshing] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [serviceState, setServiceState] = useState<
    Partial<Record<"waiter" | "bill", "sending" | "sent">>
  >({});
  const [serviceError, setServiceError] = useState<string | null>(null);

  async function requestService(type: "waiter" | "bill") {
    if (serviceState[type]) return;
    setServiceError(null);
    setServiceState((s) => ({ ...s, [type]: "sending" }));
    const err = await sendServiceRequest(restaurantSlug, tableToken, type);
    if (err) {
      setServiceError(err);
      setServiceState((s) => ({ ...s, [type]: undefined }));
      return;
    }
    setServiceState((s) => ({ ...s, [type]: "sent" }));
  }
  const [now, setNow] = useState(() => new Date(initialOrder.created_at).getTime());

  const fetchLatest = useCallback(async () => {
    setRefreshing(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.rpc("get_customer_order_status", {
        p_order_id: initialOrder.id,
      });
      if (data && !data.error) {
        setOrder(data);
      }
    } finally {
      setRefreshing(false);
    }
  }, [initialOrder.id]);

  const isFinal = ["completed", "rejected", "cancelled"].includes(order.status);

  useEffect(() => {
    if (isFinal) return;
    const timer = setInterval(() => {
      fetchLatest();
    }, 4000);
    return () => clearInterval(timer);
  }, [isFinal, fetchLatest]);

  // Clock for the prep-time bar (ticks every 15s while the order is active)
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    if (isFinal) return () => clearTimeout(first);
    const timer = setInterval(tick, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [isFinal]);

  const isNegative = order.status === "rejected" || order.status === "cancelled";
  const currentStepIdx = STEPS.findIndex((s) => s.key === order.status);
  const elapsedMin = Math.max(
    0,
    Math.floor((now - new Date(order.created_at).getTime()) / 60000)
  );
  const progress = progressFor(order.status, elapsedMin);
  const headline = HEADLINE[order.status] ?? HEADLINE.new;
  const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = order.items.reduce((s, i) => s + Number(i.price) * i.quantity, 0);

  let etaLabel = `${ESTIMATE_MIN}–${ESTIMATE_MAX} min`;
  let etaCaption = "Estimated preparation time";
  if (order.status === "preparing") {
    const left = Math.max(1, ESTIMATE_MAX - elapsedMin);
    etaLabel = elapsedMin >= ESTIMATE_MAX ? "Almost ready" : `~${left} min left`;
  } else if (order.status === "ready") {
    etaLabel = "Ready now";
    etaCaption = "Your food is on its way";
  } else if (order.status === "completed") {
    etaLabel = "Served";
    etaCaption = "Thanks for dining with us";
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-100 via-slate-50 to-slate-100 px-4 pb-10 pt-5 text-slate-900">
      <div className="mx-auto max-w-lg">
        <div className="mb-5 flex items-center justify-between">
          <Link
            href={menuUrl}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Menu
          </Link>
          <button
            onClick={fetchLatest}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {isFinal ? "Refresh" : "Live"}
            {!isFinal && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />}
          </button>
        </div>

        {/* Headline */}
        <div className="animate-scale-in flex flex-col items-center text-center">
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full text-white shadow-xl ${
              isNegative
                ? "bg-red-500 shadow-red-500/30"
                : order.status === "ready"
                ? "bg-orange-500 shadow-orange-500/30"
                : "bg-slate-900 shadow-slate-900/30"
            }`}
          >
            {headline.icon}
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{headline.title}</h1>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-slate-200/70 px-3 py-1 text-xs font-bold text-slate-700">
            {order.order_number} • {order.table_label}
          </span>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {order.restaurant_name} • Placed at {formatTime(order.created_at)}
          </p>
        </div>

        {isNegative ? (
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
            <XCircle className="h-6 w-6 shrink-0 text-red-600" />
            <div>
              <p className="font-bold capitalize">Order {order.status}</p>
              <p className="text-xs text-red-700">
                Please check with restaurant staff for assistance.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Prep-time card */}
            <div className="animate-fade-up mt-6 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  {order.status === "ready" ? (
                    <BellRing className="h-5 w-5" />
                  ) : order.status === "completed" ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <Timer className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">{etaCaption}</p>
                  <p className="text-lg font-black leading-tight">{etaLabel}</p>
                </div>
              </div>
              <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>

            {/* Status timeline */}
            <div className="animate-fade-up mt-3 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xs">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                Order status
              </p>
              <ol>
                {STEPS.map((step, idx) => {
                  const done = currentStepIdx > idx || order.status === "completed";
                  const active = currentStepIdx === idx && order.status !== "completed";
                  const last = idx === STEPS.length - 1;
                  return (
                    <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                      {!last && (
                        <span
                          className={`absolute left-[11px] top-6 h-[calc(100%-20px)] w-0.5 rounded-full ${
                            done ? "bg-slate-900" : "bg-slate-200"
                          }`}
                        />
                      )}
                      <span
                        className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          done
                            ? "bg-slate-900 text-white"
                            : active
                            ? "bg-orange-500 text-white ring-4 ring-orange-500/20"
                            : "border-2 border-slate-200 bg-white"
                        }`}
                      >
                        {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        {active && <span className="h-2 w-2 animate-pulse rounded-full bg-white" />}
                      </span>
                      <div className="-mt-0.5">
                        <p
                          className={`text-sm font-bold ${
                            done || active ? "text-slate-900" : "text-slate-400"
                          }`}
                        >
                          {step.label}
                        </p>
                        {(active || (done && last)) && (
                          <p className="text-xs text-slate-500">{step.hint}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </>
        )}

        {/* Your Bill */}
        <div className="animate-fade-up mt-3 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-base font-extrabold">Your Bill</p>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              {itemCount} item{itemCount === 1 ? "" : "s"}
            </span>
          </div>
          <div className="space-y-2.5">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-2 text-sm">
                <div className="flex min-w-0 gap-2">
                  <span className="shrink-0 font-bold text-slate-400">{item.quantity}×</span>
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">{item.name}</span>
                    {item.note && (
                      <p className="text-xs text-amber-700">Note: {item.note}</p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 font-semibold text-slate-700">
                  {formatMoney(Number(item.price) * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1.5 border-t border-dashed border-slate-200 pt-3 text-xs text-slate-500">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Payment</span>
              <span className="font-bold text-slate-800">
                {paymentLabel(order.payment_method)}
                {order.payment_status === "demo_paid" && (
                  <span className="ml-1.5 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                    Demo payment
                  </span>
                )}
              </span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-base font-extrabold">Total</span>
            <span className="text-xl font-black">{formatMoney(order.total)}</span>
          </div>
        </div>

        {/* Table services */}
        {!isNegative && (
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {(["waiter", "bill"] as const).map((type) => {
              const state = serviceState[type];
              return (
                <button
                  key={type}
                  type="button"
                  disabled={Boolean(state)}
                  onClick={() => requestService(type)}
                  className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-bold transition ${
                    state === "sent"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-800 shadow-2xs hover:bg-slate-50"
                  }`}
                >
                  {state === "sending" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : state === "sent" ? (
                    <Check className="h-4 w-4" />
                  ) : type === "waiter" ? (
                    <Bell className="h-4 w-4" />
                  ) : (
                    <Receipt className="h-4 w-4" />
                  )}
                  {state === "sent"
                    ? type === "waiter"
                      ? "Waiter coming"
                      : "Bill requested"
                    : type === "waiter"
                    ? "Call Waiter"
                    : "Request Bill"}
                </button>
              );
            })}
          </div>
        )}
        {serviceError && (
          <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {serviceError}
          </p>
        )}

        {/* Review once the food is out */}
        {(order.status === "ready" || order.status === "completed") && (
          <div className="animate-fade-up mt-3 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <Star className="h-4 w-4" />
              </span>
              <p className="text-base font-extrabold">Rate your meal</p>
            </div>
            <ReviewForm
              slug={restaurantSlug}
              tableToken={tableToken}
              orderId={order.id}
              compact
            />
          </div>
        )}

        {/* Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setShowReceipt(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-2xs hover:bg-slate-50"
          >
            <Receipt className="h-4 w-4" />
            Receipt / PDF
          </button>
          <a
            href={`${menuUrl}#menu`}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-slate-900/20 hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Order more
          </a>
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
          <Clock className="h-3 w-3" />
          This page updates automatically
        </p>
      </div>

      {showReceipt && (
        <OrderReceiptModal
          order={order}
          restaurant={{ name: order.restaurant_name }}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  );
}
