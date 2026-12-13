"use client";

import { MessageSquareQuote, Star } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { Review } from "@/types/database";

function Stars({ value, size = "h-3.5 w-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${
            n <= Math.round(value) ? "fill-orange-400 text-orange-400" : "text-slate-300"
          }`}
        />
      ))}
    </span>
  );
}

export default function OwnerReviewsPanel({ reviews }: { reviews: Review[] }) {
  const count = reviews.length;
  const average = count ? reviews.reduce((s, r) => s + r.rating, 0) / count : 0;
  const distribution = [5, 4, 3, 2, 1].map((n) => ({
    n,
    total: reviews.filter((r) => r.rating === n).length,
  }));

  return (
    <div className="ui-card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
            <MessageSquareQuote className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Guest Reviews</h2>
            <p className="text-xs text-slate-500">Ratings left from table QR menus</p>
          </div>
        </div>
      </div>

      {count === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
          No reviews yet. Guests can rate their visit from the menu and order screens.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="rounded-2xl bg-slate-900 p-4 text-white lg:col-span-4">
            <p className="text-4xl font-black">{average.toFixed(1)}</p>
            <div className="mt-1">
              <Stars value={average} size="h-4 w-4" />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {count} review{count === 1 ? "" : "s"} (latest {count >= 50 ? "50" : count})
            </p>
            <div className="mt-4 space-y-1.5">
              {distribution.map((d) => (
                <div key={d.n} className="flex items-center gap-2 text-[11px]">
                  <span className="w-3 font-bold text-slate-300">{d.n}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-orange-400"
                      style={{ width: `${(d.total / count) * 100}%` }}
                    />
                  </div>
                  <span className="w-5 text-right text-slate-400">{d.total}</span>
                </div>
              ))}
            </div>
          </div>

          <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-1 lg:col-span-8">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <Stars value={r.rating} />
                  <span className="text-[11px] text-slate-400">
                    {r.table?.label ? `${r.table.label} • ` : ""}
                    {formatDateTime(r.created_at)}
                  </span>
                </div>
                {r.comment ? (
                  <p className="mt-1.5 text-sm text-slate-700">{r.comment}</p>
                ) : (
                  <p className="mt-1.5 text-xs italic text-slate-400">No comment</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
