"use client";

import { useEffect, useRef, useState } from "react";
import { createDemoClient, actAs, currentRole, currentUser, getDb, type DemoRole } from "./db";
import { REFRESH_EVENT } from "./cache";
import { getAccessibleRestaurants } from "@/lib/restaurants";
import type { Category, DiningTable, MenuChange, MenuItem, Order, Organization, Profile, Restaurant, Review } from "@/types/database";

/** Loads page data on the client and reloads it when the page asks for a refresh. */
export function useDemoData<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    let alive = true;
    const go = () => loadRef.current().then((d) => alive && setData(d));
    go();
    window.addEventListener(REFRESH_EVENT, go);
    return () => {
      alive = false;
      window.removeEventListener(REFRESH_EVENT, go);
    };
  }, [key]);
  return data;
}

const AS: Record<string, DemoRole> = { owner: "owner", manager: "branch_manager", kitchen: "kitchen_staff", admin: "super_admin" };

/** Pick the demo identity for a portal: ?as= wins, else keep the current one if it is allowed. */
export function ensureRole(allowed: DemoRole[], as?: string) {
  getDb();
  const wanted = as ? AS[as] : undefined;
  if (wanted && allowed.includes(wanted)) actAs(wanted);
  else if (!allowed.includes(currentRole() as DemoRole)) actAs(allowed[0]);
}

async function session() {
  const supabase = createDemoClient();
  const user = currentUser()!;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  const { data: org } = profile?.organization_id
    ? await supabase.from("organizations").select("id, is_active, business_name").eq("id", profile.organization_id).maybeSingle()
    : { data: null };
  const suspended = org && org.is_active === false ? (org.business_name as string) : null;
  return { supabase, profile: profile as Profile, suspended };
}

export async function loadKitchen(requestedId?: string) {
  const { supabase, profile, suspended } = await session();
  const restaurants = await getAccessibleRestaurants(supabase, profile);
  const isOwner = profile.role === "owner";
  const active = (isOwner ? restaurants.find((r) => r.id === requestedId) : undefined) || restaurants[0];
  const [{ data: orders }, { data: tables }] = await Promise.all([
    supabase.from("orders").select("*, table:tables(label), order_items(*)").eq("restaurant_id", active.id).order("created_at", { ascending: false }).limit(80),
    supabase.from("tables").select("*").eq("restaurant_id", active.id).eq("is_active", true).order("label"),
  ]);
  return {
    suspended,
    profile,
    restaurant: active,
    restaurants: isOwner ? restaurants : [active],
    isKitchenOnly: profile.role === "kitchen_staff",
    initialOrders: (orders as Order[]) || [],
    initialTables: sortTables((tables as DiningTable[]) || []),
  };
}

/** "Table 2" before "Table 10" */
function sortTables(rows: DiningTable[]) {
  return [...rows].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

export async function loadOwner(requestedId?: string) {
  const { supabase, profile, suspended } = await session();
  const restaurants = await getAccessibleRestaurants(supabase, profile);
  const isOwner = profile.role === "owner";
  const active = (isOwner ? restaurants.find((r) => r.id === requestedId) : undefined) || restaurants[0];
  const branchIds = restaurants.map((r) => r.id);
  const [cats, items, tables, orders, allOrders, staff, changes, reviews] = await Promise.all([
    supabase.from("categories").select("*").eq("restaurant_id", active.id).order("sort_order"),
    supabase.from("menu_items").select("*").eq("restaurant_id", active.id).order("created_at"),
    supabase.from("tables").select("*").eq("restaurant_id", active.id).order("label"),
    supabase.from("orders").select("*, table:tables(label), order_items(*)").eq("restaurant_id", active.id).order("created_at", { ascending: false }).limit(100),
    isOwner ? supabase.from("orders").select("id, restaurant_id, status, total, created_at").in("restaurant_id", branchIds) : Promise.resolve({ data: [] }),
    isOwner && profile.organization_id
      ? supabase.from("profiles").select("*").eq("organization_id", profile.organization_id).in("role", ["branch_manager", "kitchen_staff"]).order("created_at")
      : Promise.resolve({ data: [] }),
    isOwner ? supabase.from("menu_changes").select("*, restaurant:restaurants(name)").in("restaurant_id", branchIds).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
    supabase.from("reviews").select("*, table:tables(label)").eq("restaurant_id", active.id).order("created_at", { ascending: false }).limit(50),
  ]);
  return {
    suspended,
    profile,
    restaurant: active as Restaurant,
    restaurants,
    initialCategories: (cats.data as Category[]) || [],
    initialItems: (items.data as MenuItem[]) || [],
    initialTables: sortTables((tables.data as DiningTable[]) || []),
    initialOrders: (orders.data as Order[]) || [],
    initialAllBranchOrders: (allOrders.data as Pick<Order, "id" | "restaurant_id" | "status" | "total" | "created_at">[]) || [],
    initialStaff: (staff.data as Profile[]) || [],
    initialMenuChanges: (changes.data as MenuChange[]) || [],
    initialReviews: (reviews.data as Review[]) || [],
    isOwner,
  };
}

export async function loadAdmin() {
  const { supabase, profile } = await session();
  const [{ data: organizations }, { data: owners }, { data: branches }] = await Promise.all([
    supabase.from("organizations").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").eq("role", "owner"),
    supabase.from("restaurants").select("id, organization_id, name, address, phone, logo_url, is_active, slug, created_at").order("created_at"),
  ]);
  return {
    profile,
    initialOrganizations: (organizations as Organization[]) || [],
    initialOwners: (owners as Profile[]) || [],
    initialBranches: (branches as Restaurant[]) || [],
  };
}

export async function loadMenu(slug: string, token: string) {
  const { data } = await createDemoClient().rpc("get_customer_menu", { p_slug: slug, p_table_token: token });
  return data;
}

export async function loadOrder(orderId: string) {
  const { data } = await createDemoClient().rpc("get_customer_order_status", { p_order_id: orderId });
  return data;
}
