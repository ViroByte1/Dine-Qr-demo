"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Keeps the demo restaurant alive: guests order, the kitchen works through tickets,
// tables call waiters and leave reviews. Only one open tab drives it (leader lock).
import { emitChange, getDb, table, uid, type Row } from "./db";
import { placeOrder } from "./rpc";
import { SIDE_PRICE } from "./seed";

const LEADER_KEY = "dineqr-demo:sim-leader";
const ON_KEY = "dineqr-demo:sim-on";
const TAB_ID = uid();
const SIM_BRANCHES = ["r-dubai", "r-dubai", "r-dubai", "r-dubai", "r-dubai", "r-nyc", "r-london"];

const STEP_AFTER_MS: Record<string, number> = { new: 25_000, preparing: 45_000, ready: 40_000 };
const NEXT: Record<string, string> = { new: "preparing", preparing: "ready", ready: "completed" };
const NOTES = ["Medium rare please", "No mayo", "Extra cheese", "Sauce on the side", null, null, null];
const REVIEW_TEXT = ["Super quick service!", "Ordering from the phone was so easy.", "That smash burger 🔥", null, "Will come again with family.", null];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function simEnabled() {
  try {
    return localStorage.getItem(ON_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setSimEnabled(on: boolean) {
  localStorage.setItem(ON_KEY, on ? "1" : "0");
}

function isLeader() {
  const now = Date.now();
  try {
    const cur = JSON.parse(localStorage.getItem(LEADER_KEY) || "null") as { id: string; ts: number } | null;
    if (!cur || cur.id === TAB_ID || now - cur.ts > 9000) {
      localStorage.setItem(LEADER_KEY, JSON.stringify({ id: TAB_ID, ts: now }));
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

const last = { order: Date.now() - 20_000, call: Date.now(), review: Date.now(), floor: Date.now() };

function update(name: string, row: Row, patch: Row) {
  const old = { ...row };
  Object.assign(row, patch);
  emitChange({ table: name, eventType: "UPDATE", new: row, old });
}

function advanceOrders(now: number) {
  const active = table("orders")
    .filter((o) => NEXT[o.status])
    .sort((a, b) => String(a.status_at || a.created_at).localeCompare(String(b.status_at || b.created_at)));
  for (const o of active) {
    const since = now - new Date(o.status_at || o.created_at).getTime();
    if (since > STEP_AFTER_MS[o.status]) {
      const status = NEXT[o.status];
      update("orders", o, { status, status_at: new Date(now).toISOString(), ...(status === "completed" && o.payment_method === "cash" ? { payment_status: "paid" } : {}) });
      return; // one step per tick feels natural
    }
  }
}

function newGuestOrder(now: number) {
  const restId = pick(SIM_BRANCHES);
  const rest = table("restaurants").find((r) => r.id === restId);
  if (!rest?.is_active) return;
  const busy = new Set(table("orders").filter((o) => NEXT[o.status]).map((o) => o.table_id));
  const tables = table("tables").filter((t) => t.restaurant_id === restId && t.is_open && t.is_active);
  const tbl = pick(tables.filter((t) => !busy.has(t.id)).length ? tables.filter((t) => !busy.has(t.id)) : tables);
  if (!tbl) return;
  const menu = table("menu_items").filter((m) => m.restaurant_id === restId && m.is_available);
  const mains = menu.filter((m) => m.price >= SIDE_PRICE);
  const sides = menu.filter((m) => m.price < SIDE_PRICE);
  if (!mains.length) return;
  const chosen = new Map<string, any>();
  chosen.set(pick(mains).id, { quantity: 1, note: pick(NOTES) });
  if (Math.random() < 0.4) chosen.set(pick(mains).id, { quantity: 1, note: null });
  for (let k = 0; k < 1 + Math.floor(Math.random() * 2); k++) if (sides.length) chosen.set(pick(sides).id, { quantity: 1 + Math.floor(Math.random() * 3), note: null });
  placeOrder(rest, tbl, pick(["cash", "card", "wallet", "cash"]), [...chosen].map(([menu_item_id, v]) => ({ menu_item_id, ...v })), new Date(now));
}

function tableCalls(now: number) {
  for (const r of table("service_requests").filter((s) => s.status === "open")) {
    if (now - new Date(r.created_at).getTime() > 75_000) update("service_requests", r, { status: "done", resolved_at: new Date(now).toISOString() });
  }
  if (now - last.call > 95_000) {
    last.call = now;
    const tbl = pick(table("tables").filter((t) => t.restaurant_id === "r-dubai" && t.is_open));
    if (!tbl) return;
    const type = Math.random() < 0.6 ? "waiter" : "bill";
    if (table("service_requests").some((s) => s.table_id === tbl.id && s.status === "open")) return;
    const row = { id: uid(), restaurant_id: "r-dubai", table_id: tbl.id, request_type: type, status: "open", created_at: new Date(now).toISOString(), resolved_at: null };
    table("service_requests").push(row);
    emitChange({ table: "service_requests", eventType: "INSERT", new: row, old: {} });
  }
}

function reviews(now: number) {
  if (now - last.review < 150_000) return;
  last.review = now;
  const done = table("orders").filter((o) => o.restaurant_id === "r-dubai" && o.status === "completed" && !table("reviews").some((r) => r.order_id === o.id));
  const o = done[done.length - 1];
  if (!o) return;
  const row = { id: uid(), restaurant_id: o.restaurant_id, table_id: o.table_id, order_id: o.id, rating: Math.random() < 0.75 ? 5 : 4, comment: pick(REVIEW_TEXT), created_at: new Date(now).toISOString() };
  table("reviews").push(row);
  emitChange({ table: "reviews", eventType: "INSERT", new: row, old: {} });
}

function floor(now: number) {
  if (now - last.floor < 120_000) return;
  last.floor = now;
  const busy = new Set(table("orders").filter((o) => NEXT[o.status]).map((o) => o.table_id));
  const tables = table("tables").filter((t) => t.restaurant_id === "r-dubai" && t.token !== "demo-t3");
  const closeable = tables.filter((t) => t.is_open && !busy.has(t.id));
  const openable = tables.filter((t) => !t.is_open);
  if (closeable.length > 3 && Math.random() < 0.5) update("tables", pick(closeable), { is_open: false });
  else if (openable.length) update("tables", pick(openable), { is_open: true });
}

let timer: ReturnType<typeof setInterval> | null = null;

export function startSimulator() {
  if (timer) return;
  timer = setInterval(() => {
    if (!simEnabled() || !isLeader()) return;
    getDb();
    const now = Date.now();
    advanceOrders(now);
    tableCalls(now);
    reviews(now);
    floor(now);
    if (now - last.order > 38_000 + Math.random() * 20_000) {
      last.order = now;
      newGuestOrder(now);
    }
  }, 4000);
}
