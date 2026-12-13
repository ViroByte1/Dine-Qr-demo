"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Browser ports of the guest RPCs in supabase/schema.sql + migration_v4_guest_services.sql
import { emitChange, table, uid, type Row } from "./db";

type Res = { data: any; error: { message: string } | null };
const fail = (message: string): Res => ({ data: null, error: { message } });
const ok = (data: any): Res => ({ data, error: null });

/** Demo-friendly order spacing (production uses 2 minutes). */
export const ORDER_GAP_MS = 30 * 1000;

function restaurantOpen(rest: Row) {
  const org = table("organizations").find((o) => o.id === rest.organization_id);
  return rest.is_active && (org ? org.is_active !== false : true);
}

function findTable(rest: Row, token: string) {
  return table("tables").find((t) => t.restaurant_id === rest.id && t.token === token && t.is_active);
}

export function placeOrder(rest: Row, tbl: Row, paymentMethod: string, items: { menu_item_id: string; quantity: number; note?: string }[], createdAt = new Date()) {
  let total = 0;
  const lines: Row[] = [];
  for (const it of items) {
    const mi = table("menu_items").find((m) => m.id === it.menu_item_id && m.restaurant_id === rest.id && m.is_available);
    if (!mi) throw new Error("One or more selected items are no longer available");
    const qty = Number(it.quantity) || 0;
    if (qty <= 0 || qty > 50) throw new Error("Invalid item quantity");
    total += Number(mi.price) * qty;
    lines.push({ mi, qty, note: (it.note || "").trim().slice(0, 200) || null });
  }
  const order: Row = {
    id: uid(),
    restaurant_id: rest.id,
    table_id: tbl.id,
    order_number: "ORD-" + uid().replace(/-/g, "").slice(0, 5).toUpperCase(),
    status: "new",
    payment_method: paymentMethod,
    payment_status: paymentMethod === "cash" ? "unpaid" : "demo_paid",
    total,
    created_at: createdAt.toISOString(),
  };
  // order_items first so the kitchen's refetch on INSERT sees the full ticket
  for (const l of lines) {
    table("order_items").push({ id: uid(), order_id: order.id, menu_item_id: l.mi.id, name_snapshot: l.mi.name, price_snapshot: l.mi.price, quantity: l.qty, note: l.note });
  }
  table("orders").push(order);
  emitChange({ table: "orders", eventType: "INSERT", new: order, old: {} });
  return order;
}

export function rpc(fn: string, a: Row): Res {
  const rest = a.p_slug ? table("restaurants").find((r) => r.slug === a.p_slug) : undefined;

  switch (fn) {
    case "get_customer_menu": {
      if (!rest) return ok({ error: "RESTAURANT_NOT_FOUND" });
      const tbl = findTable(rest, a.p_table_token);
      if (!tbl) return ok({ error: "TABLE_NOT_FOUND" });
      const categories = table("categories")
        .filter((c) => c.restaurant_id === rest.id)
        .sort((x, y) => x.sort_order - y.sort_order || x.name.localeCompare(y.name))
        .map(({ id, name, sort_order }) => ({ id, name, sort_order }));
      const items = table("menu_items")
        .filter((m) => m.restaurant_id === rest.id && m.is_available)
        .sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)))
        .map(({ id, category_id, name, price, photo_url, is_available }) => ({ id, category_id, name, price, photo_url, is_available }));
      return ok({
        restaurant: {
          id: rest.id, name: rest.name, slug: rest.slug, logo_url: rest.logo_url, address: rest.address, phone: rest.phone,
          wifi_name: rest.wifi_name, wifi_password: rest.wifi_password, is_active: restaurantOpen(rest),
        },
        table: { id: tbl.id, label: tbl.label, is_open: tbl.is_open },
        categories,
        items,
      });
    }

    case "place_customer_order": {
      if (!["cash", "card", "wallet"].includes(a.p_payment_method)) return fail("Invalid payment method");
      if (!Array.isArray(a.p_items) || a.p_items.length === 0) return fail("Cart is empty");
      if (!rest || !restaurantOpen(rest)) return fail("Restaurant is currently closed");
      const tbl = findTable(rest, a.p_table_token);
      if (!tbl) return fail("Invalid or inactive table QR");
      if (!tbl.is_open) return fail("Please ask staff to start your table before ordering");
      const recent = table("orders").some((o) => o.table_id === tbl.id && Date.now() - new Date(o.created_at).getTime() < ORDER_GAP_MS);
      if (recent) return fail("Please wait 30 seconds between orders for this table (demo limit)");
      try {
        const o = placeOrder(rest, tbl, a.p_payment_method, a.p_items);
        return ok({ order_id: o.id, order_number: o.order_number, status: "new", total: o.total, payment_method: o.payment_method, payment_status: o.payment_status });
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Failed to place order");
      }
    }

    case "get_customer_order_status": {
      const o = table("orders").find((x) => x.id === a.p_order_id);
      if (!o) return ok({ error: "ORDER_NOT_FOUND" });
      const r = table("restaurants").find((x) => x.id === o.restaurant_id);
      const t = table("tables").find((x) => x.id === o.table_id);
      return ok({
        id: o.id, order_number: o.order_number, status: o.status, payment_method: o.payment_method, payment_status: o.payment_status,
        total: o.total, created_at: o.created_at, restaurant_name: r?.name, table_label: t?.label,
        items: table("order_items").filter((i) => i.order_id === o.id).map((i) => ({ id: i.id, name: i.name_snapshot, price: i.price_snapshot, quantity: i.quantity, note: i.note })),
      });
    }

    case "create_service_request": {
      if (!["waiter", "bill"].includes(a.p_type)) return ok({ error: "INVALID_REQUEST_TYPE" });
      if (!rest) return ok({ error: "RESTAURANT_NOT_FOUND" });
      if (!restaurantOpen(rest)) return ok({ error: "RESTAURANT_CLOSED" });
      const tbl = findTable(rest, a.p_table_token);
      if (!tbl) return ok({ error: "TABLE_NOT_FOUND" });
      const existing = table("service_requests").find((s) => s.table_id === tbl.id && s.request_type === a.p_type && s.status === "open");
      if (existing) return ok({ ok: true, id: existing.id, created_at: existing.created_at, duplicate: true });
      const row = { id: uid(), restaurant_id: rest.id, table_id: tbl.id, request_type: a.p_type, status: "open", created_at: new Date().toISOString(), resolved_at: null };
      table("service_requests").push(row);
      emitChange({ table: "service_requests", eventType: "INSERT", new: row, old: {} });
      return ok({ ok: true, id: row.id, created_at: row.created_at, duplicate: false });
    }

    case "submit_review": {
      const rating = Number(a.p_rating);
      if (!rating || rating < 1 || rating > 5) return ok({ error: "INVALID_RATING" });
      if (!rest) return ok({ error: "RESTAURANT_NOT_FOUND" });
      const tbl = findTable(rest, a.p_table_token);
      if (!tbl) return ok({ error: "TABLE_NOT_FOUND" });
      if (a.p_order_id) {
        if (!table("orders").some((o) => o.id === a.p_order_id && o.table_id === tbl.id)) return ok({ error: "ORDER_NOT_FOUND" });
        if (table("reviews").some((r) => r.order_id === a.p_order_id)) return ok({ error: "ALREADY_REVIEWED" });
      }
      const row = {
        id: uid(), restaurant_id: rest.id, table_id: tbl.id, order_id: a.p_order_id || null, rating,
        comment: String(a.p_comment || "").trim().slice(0, 500) || null, created_at: new Date().toISOString(),
      };
      table("reviews").push(row);
      emitChange({ table: "reviews", eventType: "INSERT", new: row, old: {} });
      return ok({ ok: true });
    }
  }
  return fail(`Unknown function ${fn}`);
}
