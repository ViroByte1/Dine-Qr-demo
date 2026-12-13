"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Clock,
  Flame,
  HandPlatter,
  Receipt,
  Star,
  Timer,
} from "lucide-react";
import OwnerReviewsPanel from "@/components/OwnerReviewsPanel";
import { formatMoney, getDayStartIso } from "@/lib/utils";
import type { MenuItem, Order, Review, ServiceRequest } from "@/types/database";

function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
}

function Tile({
  label,
  value,
  icon,
  dark,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-4 ${
        dark ? "bg-slate-900 text-white shadow-lg shadow-slate-900/15" : "ui-card"
      }`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
          dark ? "bg-white/10 text-orange-300" : "bg-orange-50 text-orange-600"
        }`}
      >
        {icon}
      </span>
      <p className={`mt-3 text-2xl font-black ${dark ? "text-white" : "text-slate-900"}`}>
        {value}
      </p>
      <p className={`text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-500"}`}>
        {label}
      </p>
    </div>
  );
}

export default function OwnerGuestsTab({
  requests,
  onResolve,
  orders,
  items,
  reviews,
}: {
  requests: ServiceRequest[];
  onResolve: (id: string) => Promise<string | null>;
  orders: Order[];
  items: MenuItem[];
  reviews: Review[];
}) {
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const open = requests.filter((r) => r.status === "open");
  const done = requests.filter((r) => r.status === "done" && r.resolved_at);
  const avgResponse = done.length
    ? Math.round(
        done.reduce(
          (s, r) =>
            s + (new Date(r.resolved_at!).getTime() - new Date(r.created_at).getTime()),
          0
        ) /
          done.length /
          60000
      )
    : null;
  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : "–";

  const bestSellers = useMemo(() => {
    const dayStart = new Date(getDayStartIso()).getTime();
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of orders) {
      if (o.status === "cancelled" || o.status === "rejected") continue;
      if (new Date(o.created_at).getTime() < dayStart) continue;
      for (const i of o.order_items || []) {
        const key = i.menu_item_id || i.name_snapshot;
        const row = map.get(key) || { name: i.name_snapshot, qty: 0, revenue: 0 };
        row.qty += i.quantity;
        row.revenue += i.quantity * Number(i.price_snapshot);
        map.set(key, row);
      }
    }
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
  }, [orders]);

  const soldOut = items.filter((i) => !i.is_available);
  const topQty = bestSellers[0]?.qty || 1;

  async function handleResolve(id: string) {
    setResolvingId(id);
    try {
      await onResolve(id);
    } finally {
      setResolvingId(null);
    }
  }

  return (
    <div className="animate-fade-up space-y-5">
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Tile dark label="Open table calls" value={open.length} icon={<BellRing className="h-4 w-4" />} />
        <Tile label="Calls today" value={requests.length} icon={<HandPlatter className="h-4 w-4" />} />
        <Tile
          label="Avg. response"
          value={avgResponse === null ? "–" : `${avgResponse} min`}
          icon={<Timer className="h-4 w-4" />}
        />
        <Tile label="Guest rating" value={avgRating} icon={<Star className="h-4 w-4" />} />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Live table calls */}
        <div className="ui-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Live Table Calls</h2>
              <p className="text-xs text-slate-500">Waiter and bill requests from guest QR menus</p>
            </div>
            {open.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                {open.length} waiting
              </span>
            )}
          </div>

          {requests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No table calls today. When a guest taps Request Waiter or Request Bill it shows up
              here and on the kitchen screen.
            </p>
          ) : (
            <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {[...open, ...requests.filter((r) => r.status === "done")].map((r) => {
                const isBill = r.request_type === "bill";
                const isOpen = r.status === "open";
                return (
                  <li
                    key={r.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                      isOpen ? "border-orange-200 bg-orange-50/60" : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isOpen ? "bg-slate-900 text-orange-300" : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {isBill ? <Receipt className="h-4 w-4" /> : <HandPlatter className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-slate-900">
                          {r.table?.label || "Table"} • {isBill ? "Bill" : "Waiter"}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          {isOpen
                            ? `Waiting ${minutesSince(r.created_at, now)} min`
                            : `Handled in ${Math.max(
                                1,
                                Math.round(
                                  (new Date(r.resolved_at || r.created_at).getTime() -
                                    new Date(r.created_at).getTime()) /
                                    60000
                                )
                              )} min`}
                        </p>
                      </div>
                    </div>
                    {isOpen ? (
                      <button
                        type="button"
                        disabled={resolvingId === r.id}
                        onClick={() => handleResolve(r.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {resolvingId === r.id ? "..." : "Done"}
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] font-bold text-emerald-600">Handled</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Best sellers + sold out */}
        <div className="space-y-5 lg:col-span-5">
          <div className="ui-card p-5">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Flame className="h-4 w-4 text-orange-500" />
              Best Sellers Today
            </h2>
            {bestSellers.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No orders yet today.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {bestSellers.map((b, idx) => (
                  <li key={b.name}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-bold text-slate-800">
                        {idx + 1}. {b.name}
                      </span>
                      <span className="shrink-0 text-slate-500">
                        {b.qty} sold • {formatMoney(b.revenue)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400"
                        style={{ width: `${(b.qty / topQty) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="ui-card p-5">
            <h2 className="text-base font-extrabold text-slate-900">Sold Out Right Now</h2>
            <p className="text-xs text-slate-500">
              Hidden from ordering. Switch them back on in Menu &amp; Categories.
            </p>
            {soldOut.length === 0 ? (
              <p className="mt-3 text-xs font-semibold text-emerald-600">Every dish is available.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {soldOut.map((i) => (
                  <span
                    key={i.id}
                    className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 ring-1 ring-red-200"
                  >
                    {i.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <OwnerReviewsPanel reviews={reviews} />
    </div>
  );
}
