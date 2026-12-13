"use client";

import Link from "next/link";
import { useState } from "react";
import KitchenDisplayClient from "@/components/KitchenDisplayClient";
import OwnerDashboardClient from "@/components/OwnerDashboardClient";
import SuperAdminClient from "@/components/SuperAdminClient";
import CustomerMenuClient from "@/components/CustomerMenuClient";
import CustomerOrderStatusClient from "@/components/CustomerOrderStatusClient";
import { ensureRole, loadAdmin, loadKitchen, loadMenu, loadOrder, loadOwner, useDemoData } from "./loaders";

function Loading({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`flex min-h-screen items-center justify-center ${dark ? "bg-slate-950" : "bg-slate-50"}`}>
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
    </div>
  );
}

function Notice({ title, body, href = "/", cta = "Back to demo" }: { title: string; body: string; href?: string; cta?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{body}</p>
        <Link href={href} className="mt-5 inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          {cta}
        </Link>
      </div>
    </div>
  );
}

/** Runs once per mount, before the first data load, so loaders see the right identity. */
function useRole(allowed: Parameters<typeof ensureRole>[0], as?: string) {
  useState(() => {
    if (typeof window !== "undefined") ensureRole(allowed, as);
    return true;
  });
}

export function KitchenView({ restaurantId, as }: { restaurantId?: string; as?: string }) {
  useRole(["owner", "branch_manager", "kitchen_staff"], as);
  const d = useDemoData(() => loadKitchen(restaurantId), `k:${restaurantId}`);
  if (!d) return <Loading dark />;
  if (d.suspended) return <Notice title="Account Suspended" body={`${d.suspended} is currently paused by the platform admin. Re-activate it from the Super Admin console.`} href="/admin?as=admin" cta="Open Super Admin" />;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { suspended: _s, ...props } = d;
  return <KitchenDisplayClient key={d.restaurant.id} {...props} />;
}

export function OwnerView({ restaurantId, as }: { restaurantId?: string; as?: string }) {
  useRole(["owner", "branch_manager"], as);
  const d = useDemoData(() => loadOwner(restaurantId), `k:${restaurantId}`);
  if (!d) return <Loading />;
  if (d.suspended) return <Notice title="Account Suspended" body={`${d.suspended} is currently paused by the platform admin. Re-activate it from the Super Admin console.`} href="/admin?as=admin" cta="Open Super Admin" />;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { suspended: _s, ...props } = d;
  return <OwnerDashboardClient key={d.restaurant.id} {...props} />;
}

export function AdminView() {
  useRole(["super_admin"], "admin");
  const d = useDemoData(() => loadAdmin(), "admin");
  if (!d) return <Loading />;
  return <SuperAdminClient {...d} />;
}

export function MenuView({ slug, token }: { slug: string; token: string }) {
  const d = useDemoData(() => loadMenu(slug, token), `${slug}/${token}`);
  if (!d) return <Loading />;
  if (d.error) return <Notice title="Invalid QR Code" body="This table QR link is invalid or inactive. Please ask restaurant staff for a valid table QR." />;
  return <CustomerMenuClient data={d} restaurantSlug={slug} tableToken={token} />;
}

export function OrderView({ slug, token, orderId }: { slug: string; token: string; orderId: string }) {
  const menuUrl = `/r/${encodeURIComponent(slug)}/t/${encodeURIComponent(token)}`;
  const d = useDemoData(() => loadOrder(orderId), orderId);
  if (!d) return <Loading />;
  if (d.error) return <Notice title="Order Not Found" body="We could not find that order receipt." href={menuUrl} cta="Back to Menu" />;
  return <CustomerOrderStatusClient initialOrder={d} menuUrl={menuUrl} restaurantSlug={slug} tableToken={token} />;
}
