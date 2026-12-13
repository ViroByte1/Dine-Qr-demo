"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "@/demo/navigation";
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  X,
  UtensilsCrossed,
  Clock,
  Store,
  Loader2,
  Search,
  MapPin,
  RefreshCw,
  PhoneCall,
  Navigation,
  Share2,
  ClipboardList,
  Banknote,
  CreditCard,
  Wallet,
  Check,
  ChevronRight,
  Bell,
  Receipt,
  Wifi,
  Star,
  ArrowRight,
  ArrowLeft,
  Pizza,
  Hamburger,
  CupSoda,
} from "lucide-react";
import GuestServiceSheet, { type GuestService } from "@/components/GuestServiceSheet";
import { createClient } from "@/lib/supabase/client";
import { formatMoney, viaProxy } from "@/lib/utils";
import {
  parseLastOrder,
  readLastOrderRaw,
  saveLastOrder,
  subscribeStorage,
} from "@/lib/lastOrder";
import type { Category, MenuItem, PaymentMethod } from "@/types/database";

interface CustomerMenuData {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    address: string | null;
    phone: string | null;
    wifi_name?: string | null;
    wifi_password?: string | null;
    is_active: boolean;
  };
  table: {
    id: string;
    label: string;
    is_open: boolean;
  };
  categories: Category[];
  items: MenuItem[];
}

interface CartEntry {
  item: MenuItem;
  quantity: number;
  note: string;
}

const PAYMENT_OPTIONS: {
  id: PaymentMethod;
  title: string;
  sub: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "cash",
    title: "Cash",
    sub: "Pay your waiter at the table",
    icon: <Banknote className="h-4 w-4" />,
  },
  {
    id: "card",
    title: "Card",
    sub: "Visa, Mastercard, Amex (demo payment)",
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    id: "wallet",
    title: "Apple / Google Pay",
    sub: "Tap to pay from your phone (demo payment)",
    icon: <Wallet className="h-4 w-4" />,
  },
];

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export default function CustomerMenuClient({
  data,
  restaurantSlug,
  tableToken,
}: {
  data: CustomerMenuData;
  restaurantSlug: string;
  tableToken: string;
}) {
  const router = useRouter();
  const { restaurant, table, categories, items } = data;
  const view = useSyncExternalStore(
    subscribeHash,
    () => (window.location.hash === "#menu" ? "menu" : "home"),
    () => "home"
  );
  function openMenu() {
    window.history.pushState(null, "", "#menu");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    window.scrollTo({ top: 0 });
  }
  function backHome() {
    if (window.location.hash === "#menu") window.history.back();
    window.scrollTo({ top: 0 });
  }

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [submitting, setSubmitting] = useState(false);
  const [refreshingTable, setRefreshingTable] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [service, setService] = useState<GuestService | null>(null);
  const [requested, setRequested] = useState<{ waiter?: number; bill?: number }>({});

  // Item detail sheet
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [detailNote, setDetailNote] = useState("");

  const canOrder = restaurant.is_active && table.is_open;

  const lastOrderId = useSyncExternalStore(
    subscribeStorage,
    () => parseLastOrder(readLastOrderRaw(restaurantSlug, tableToken), Date.now()),
    () => null
  );

  const basePath = `/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(
    tableToken
  )}`;

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const categoryCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) => {
      if (item.category_id) {
        counts.set(item.category_id, (counts.get(item.category_id) || 0) + 1);
      }
    });
    return counts;
  }, [items]);

  const groupedSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const matchCat =
        selectedCategory === "all" || item.category_id === selectedCategory;
      const matchSearch = !q || item.name.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    const catMap = new Map<
      string,
      { id: string; name: string; items: MenuItem[] }
    >();
    categories.forEach((c) => {
      catMap.set(c.id, { id: c.id, name: c.name, items: [] });
    });

    const uncategorized: MenuItem[] = [];
    filtered.forEach((item) => {
      if (item.category_id && catMap.has(item.category_id)) {
        catMap.get(item.category_id)!.items.push(item);
      } else {
        uncategorized.push(item);
      }
    });

    const result = Array.from(catMap.values()).filter((g) => g.items.length > 0);
    if (uncategorized.length > 0) {
      result.push({ id: "other", name: "Other Items", items: uncategorized });
    }
    return result;
  }, [categories, items, selectedCategory, search]);

  const cartEntries = Object.values(cart);
  const cartCount = cartEntries.reduce((sum, e) => sum + e.quantity, 0);
  const cartTotal = cartEntries.reduce(
    (sum, e) => sum + Number(e.item.price) * e.quantity,
    0
  );

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 1800);
  }

  function addItem(item: MenuItem, qty = 1, note?: string) {
    if (!canOrder) return;
    setCart((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          item,
          quantity: (existing?.quantity ?? 0) + qty,
          note: note !== undefined && note.trim() ? note : existing?.note ?? "",
        },
      };
    });
  }

  function updateQty(itemId: string, delta: number) {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[itemId];
        return clone;
      }
      return {
        ...prev,
        [itemId]: { ...existing, quantity: nextQty },
      };
    });
  }

  function updateNote(itemId: string, note: string) {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      return {
        ...prev,
        [itemId]: { ...existing, note },
      };
    });
  }

  function openDetail(item: MenuItem) {
    setDetailItem(item);
    setDetailQty(1);
    setDetailNote(cart[item.id]?.note ?? "");
  }

  function confirmDetail() {
    if (!detailItem) return;
    addItem(detailItem, detailQty, detailNote);
    flash(`${detailQty}× ${detailItem.name} added`);
    setDetailItem(null);
  }

  async function shareMenu() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: restaurant.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      flash("Menu link copied");
    } catch {
      // user dismissed the share sheet
    }
  }

  function handleCheckTable() {
    setRefreshingTable(true);
    router.refresh();
    setTimeout(() => setRefreshingTable(false), 800);
  }

  async function submitOrder() {
    if (!canOrder || cartEntries.length === 0 || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const supabase = createClient();
      const payload = cartEntries.map((entry) => ({
        menu_item_id: entry.item.id,
        quantity: entry.quantity,
        note: entry.note.trim(),
      }));

      const { data: result, error } = await supabase.rpc("place_customer_order", {
        p_slug: restaurantSlug,
        p_table_token: tableToken,
        p_payment_method: paymentMethod,
        p_items: payload,
      });

      if (error) {
        setErrorMsg(error.message);
        setSubmitting(false);
        return;
      }

      if (!result || !result.order_id) {
        setErrorMsg("Unable to place order. Please try again.");
        setSubmitting(false);
        return;
      }

      saveLastOrder(restaurantSlug, tableToken, result.order_id);
      router.push(`${basePath}/order/${result.order_id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to place order");
      setSubmitting(false);
    }
  }

  // Restaurant closed screen
  if (!restaurant.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
        <div className="animate-scale-in max-w-md rounded-3xl border border-white/10 bg-slate-900 p-8 text-center shadow-2xl">
          {restaurant.logo_url ? (
            <img
              src={viaProxy(restaurant.logo_url)}
              alt={restaurant.name}
              className="mx-auto mb-4 h-16 w-16 rounded-2xl border border-white/15 object-cover"
            />
          ) : (
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
              <Store className="h-8 w-8" />
            </div>
          )}
          <h1 className="text-2xl font-extrabold">{restaurant.name}</h1>
          <span className="mt-2.5 inline-block rounded-full bg-red-500/20 px-3.5 py-1 text-xs font-bold uppercase tracking-wide text-red-300">
            Closed
          </span>
          <p className="mt-3 text-sm text-slate-400">
            This restaurant is currently closed and not accepting QR orders right now.
          </p>
        </div>
      </div>
    );
  }

  const quickActions: {
    key: string;
    label: string;
    sub: string;
    icon: React.ReactNode;
    href?: string;
    onClick?: () => void;
    highlight?: boolean;
  }[] = [];

  if (lastOrderId) {
    quickActions.push({
      key: "track",
      label: "Track Order",
      sub: "Live kitchen status",
      icon: <ClipboardList className="h-4 w-4" />,
      href: `${basePath}/order/${lastOrderId}`,
      highlight: true,
    });
  }
  quickActions.push({
    key: "waiter",
    label: "Request Waiter",
    sub: requested.waiter ? "On the way ✓" : "One tap to call",
    icon: <Bell className="h-4 w-4" />,
    onClick: () => setService("waiter"),
    highlight: Boolean(requested.waiter),
  });
  if (restaurant.wifi_name) {
    quickActions.push({
      key: "wifi",
      label: "Free WiFi",
      sub: restaurant.wifi_name,
      icon: <Wifi className="h-4 w-4" />,
      onClick: () => setService("wifi"),
    });
  }
  quickActions.push({
    key: "bill",
    label: "Request Bill",
    sub: requested.bill ? "On the way ✓" : "Bring the bill",
    icon: <Receipt className="h-4 w-4" />,
    onClick: () => setService("bill"),
    highlight: Boolean(requested.bill),
  });
  quickActions.push({
    key: "review",
    label: "Reviews",
    sub: "Rate your visit",
    icon: <Star className="h-4 w-4" />,
    onClick: () => setService("review"),
  });

  // Keep the service grid an even 2x2: fill the gap with a Call tile.
  if (quickActions.filter((q) => q.key !== "track").length % 2 === 1) {
    quickActions.push(
      restaurant.phone
        ? {
            key: "call",
            label: "Call Restaurant",
            sub: restaurant.phone,
            icon: <PhoneCall className="h-4 w-4" />,
            href: `tel:${restaurant.phone.replace(/\s+/g, "")}`,
          }
        : {
            key: "menu",
            label: "Full Menu",
            sub: `${items.length} dishes`,
            icon: <UtensilsCrossed className="h-4 w-4" />,
            onClick: () => openMenu(),
          }
    );
  }

  // Secondary contact links shown as small chips
  const contactLinks: { key: string; label: string; icon: React.ReactNode; href?: string; onClick?: () => void }[] = [];
  if (restaurant.phone && !quickActions.some((q) => q.key === "call")) {
    contactLinks.push({
      key: "call",
      label: "Call",
      icon: <PhoneCall className="h-3.5 w-3.5" />,
      href: `tel:${restaurant.phone.replace(/\s+/g, "")}`,
    });
  }
  if (restaurant.address) {
    contactLinks.push({
      key: "map",
      label: "Directions",
      icon: <Navigation className="h-3.5 w-3.5" />,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${restaurant.name} ${restaurant.address}`
      )}`,
    });
  }
  contactLinks.push({
    key: "share",
    label: "Share menu",
    icon: <Share2 className="h-3.5 w-3.5" />,
    onClick: shareMenu,
  });

  const tileClass = (highlight?: boolean) =>
    `group flex flex-col items-start gap-2.5 rounded-2xl border p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] ${
      highlight
        ? "border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50"
        : "border-slate-200/90 bg-white"
    }`;

  const tileIconClass = (highlight?: boolean) =>
    `flex h-9 w-9 items-center justify-center rounded-xl ${
      highlight ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-600 ring-1 ring-orange-100"
    }`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-100 via-slate-50 to-slate-100 pb-28 text-slate-900">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {restaurant.logo_url ? (
              <img
                src={viaProxy(restaurant.logo_url)}
                alt={restaurant.name}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                <UtensilsCrossed className="h-4 w-4" />
              </div>
            )}
            <span className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
              {restaurant.name}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  table.is_open ? "animate-pulse bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {table.label}
            </span>

            {canOrder && (
              <button
                onClick={() => setCartOpen(true)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-2xs transition hover:bg-slate-50"
                aria-label="Open cart"
              >
                <ShoppingBag className="h-4 w-4" />
                {cartCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-extrabold text-white">
                    {cartCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-5 sm:pt-7">
        {view === "home" && (
        <>
        {/* Welcome */}
        <div className="animate-fade-up mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
              Welcome to
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {restaurant.name}
            </h1>
            {restaurant.address && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-orange-500" />
                {restaurant.address}
              </p>
            )}
          </div>
          <span
            className={`mb-1 inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
              table.is_open
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                table.is_open ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            {table.is_open ? "Ordering open" : "Waiting for staff"}
          </span>
        </div>

        {/* Hero card + View Menu (reference layout, DineQR colours) */}
        <section className="animate-fade-up relative mb-3 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 p-5 text-white shadow-lg">
          <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-orange-500/25 blur-3xl" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[22px] font-black leading-tight tracking-tight sm:text-3xl">
                Order from
                <br />
                your table
              </h2>
              <span className="mt-2.5 inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-orange-200">
                {canOrder ? "Fresh & fast" : "Ordering opens soon"}
              </span>
            </div>
            <div className="relative h-24 w-28 shrink-0" aria-hidden>
              <span className="absolute right-1 top-0 flex h-14 w-14 rotate-6 items-center justify-center rounded-2xl bg-orange-500 shadow-lg shadow-orange-500/30">
                <Hamburger className="h-8 w-8 text-white" />
              </span>
              <span className="absolute bottom-0 left-2 flex h-12 w-12 -rotate-12 items-center justify-center rounded-2xl bg-white shadow-md">
                <Pizza className="h-7 w-7 text-orange-500" />
              </span>
              <span className="absolute bottom-3 right-0 flex h-9 w-9 rotate-12 items-center justify-center rounded-xl bg-amber-400/90">
                <CupSoda className="h-5 w-5 text-slate-900" />
              </span>
            </div>
          </div>
        </section>

        <button
          type="button"
          onClick={openMenu}
          className="animate-fade-up mb-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:brightness-105 active:scale-[0.99]"
        >
          View Menu
          <ArrowRight className="h-4 w-4" />
        </button>

        {/* Quick action tiles */}
        <section
          className="animate-fade-up grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {quickActions.map((a) => {
            const rest = quickActions.filter((q) => q.key !== "track");
            const span =
              a.key === "track" ||
              (rest.length % 2 === 1 && a.key === rest[rest.length - 1].key)
                ? " col-span-2"
                : "";
            const inner = (
              <>
                <span className={tileIconClass(a.highlight)}>{a.icon}</span>
                <span className="min-w-0 max-w-full">
                  <span className="block text-sm font-extrabold leading-tight text-slate-900">
                    {a.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                    {a.sub}
                  </span>
                </span>
              </>
            );
            if (a.href?.startsWith("tel:")) {
              return (
                <a key={a.key} href={a.href} className={tileClass(a.highlight) + span}>
                  {inner}
                </a>
              );
            }
            if (a.href) {
              return (
                <Link key={a.key} href={a.href} className={tileClass(a.highlight) + span}>
                  {inner}
                </Link>
              );
            }
            return (
              <button
                key={a.key}
                type="button"
                onClick={a.onClick}
                className={tileClass(a.highlight) + span}
              >
                {inner}
              </button>
            );
          })}
        </section>

        {/* Contact chips */}
        <div className="no-scrollbar mb-6 mt-3 flex gap-2 overflow-x-auto">
          {contactLinks.map((c) => {
            const cls =
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50";
            return c.href ? (
              <a
                key={c.key}
                href={c.href}
                target={c.href.startsWith("http") ? "_blank" : undefined}
                rel="noreferrer"
                className={cls}
              >
                {c.icon}
                {c.label}
              </a>
            ) : (
              <button key={c.key} type="button" onClick={c.onClick} className={cls}>
                {c.icon}
                {c.label}
              </button>
            );
          })}
        </div>

        </>
        )}

        {view === "menu" && (
        <>
        {/* Table closed banner */}
        {!table.is_open && (
          <div className="animate-fade-up mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50 p-4 text-amber-950 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-200/70 text-amber-800">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold">
                  Please ask staff to start your table
                </p>
                <p className="mt-0.5 text-xs text-amber-900/80">
                  Browse the menu below—ordering unlocks as soon as staff opens {table.label}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCheckTable}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingTable ? "animate-spin" : ""}`}
              />
              Check Table Status
            </button>
          </div>
        )}

        {/* Menu */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={backHome}
                aria-label="Back to home"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-xl font-extrabold tracking-tight">Digital Menu</h2>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {items.length} dishes
            </span>
          </div>

          {/* Search & Category Filter Bar (sticky under header) */}
          <div className="sticky top-[57px] z-20 -mx-4 mb-5 space-y-2.5 bg-slate-50/95 px-4 pb-2.5 pt-1 backdrop-blur">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes, burgers, drinks..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-base shadow-2xs outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 sm:text-sm"
              />
            </div>

            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              <button
                onClick={() => setSelectedCategory("all")}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedCategory === "all"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                All
              </button>
              {categories.map((cat) => {
                const count = categoryCountMap.get(cat.id) || 0;
                if (count === 0) return null;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                      selectedCategory === cat.id
                        ? "bg-slate-900 text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {cat.name}
                    <span
                      className={`ml-1.5 ${
                        selectedCategory === cat.id ? "text-orange-300" : "text-slate-400"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Menu Sections */}
          {groupedSections.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
              <UtensilsCrossed className="mx-auto mb-3 h-8 w-8 text-slate-300" />
              <p className="font-bold text-slate-700">No dishes found</p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing your search or selecting another category.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {groupedSections.map((section) => (
                <section key={section.id}>
                  <div className="mb-3 flex items-center gap-2.5">
                    <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                      {section.name}
                    </h3>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {section.items.map((item) => {
                      const qty = cart[item.id]?.quantity || 0;
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openDetail(item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") openDetail(item);
                          }}
                          className={`animate-fade-up group flex cursor-pointer items-center gap-3.5 rounded-2xl border bg-white p-3 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${
                            qty > 0
                              ? "border-orange-300 ring-2 ring-orange-500/10"
                              : "border-slate-200/90 hover:border-slate-300"
                          }`}
                        >
                          {item.photo_url ? (
                            <img
                              src={viaProxy(item.photo_url)}
                              alt={item.name}
                              className="h-20 w-20 shrink-0 rounded-xl border border-slate-100 object-cover transition duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-50 text-slate-400">
                              <UtensilsCrossed className="h-6 w-6" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <h4 className="line-clamp-2 text-sm font-extrabold text-slate-900 sm:text-[15px]">
                              {item.name}
                            </h4>
                            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                              {section.name} • Tap for details
                            </p>
                            <p className="mt-1.5 text-[15px] font-black text-slate-900">
                              {formatMoney(item.price)}
                            </p>
                          </div>

                          {canOrder && (
                            <div
                              className="shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {qty === 0 ? (
                                <button
                                  onClick={() => {
                                    addItem(item);
                                    flash(`${item.name} added`);
                                  }}
                                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm transition hover:bg-orange-500 active:scale-90"
                                  aria-label={`Add ${item.name}`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              ) : (
                                <div className="flex flex-col items-center gap-1 rounded-full border border-orange-200 bg-orange-50 p-1">
                                  <button
                                    onClick={() => updateQty(item.id, 1)}
                                    className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-500 text-white shadow-2xs hover:bg-orange-600"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="text-xs font-extrabold text-slate-900">
                                    {qty}
                                  </span>
                                  <button
                                    onClick={() => updateQty(item.id, -1)}
                                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        </>
        )}

        <footer className="mt-12 text-center text-xs text-slate-400">
          Powered by <span className="font-bold text-slate-500">DineQR</span> • Table Ordering
        </footer>
      </main>

      {/* Toast */}
      {toast && (
        <div className="animate-scale-in pointer-events-none fixed inset-x-0 top-16 z-[60] flex justify-center px-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xl">
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            {toast}
          </span>
        </div>
      )}

      {/* Floating Cart Bar */}
      {canOrder && cartCount > 0 && !cartOpen && !detailItem && !service && (
        <div className="animate-slide-up fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
          <div className="mx-auto max-w-4xl">
            <button
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3.5 text-white shadow-2xl shadow-slate-900/30 transition hover:brightness-110 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-orange-500 px-2 text-xs font-extrabold">
                  {cartCount}
                </span>
                <span className="text-sm font-bold">View Cart &amp; Checkout</span>
              </div>
              <span className="inline-flex items-center gap-1 text-base font-extrabold text-orange-300">
                {formatMoney(cartTotal)}
                <ChevronRight className="h-4 w-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Guest service sheet: waiter / bill / wifi / review */}
      {service && (
        <GuestServiceSheet
          service={service}
          onClose={() => setService(null)}
          slug={restaurantSlug}
          tableToken={tableToken}
          tableLabel={table.label}
          wifiName={restaurant.wifi_name}
          wifiPassword={restaurant.wifi_password}
          lastOrderId={lastOrderId}
          requestedAt={
            service === "waiter" || service === "bill" ? requested[service] ?? null : null
          }
          onRequested={(type) => {
            setRequested((prev) => ({ ...prev, [type]: Date.now() }));
            flash(type === "waiter" ? "Waiter requested" : "Bill requested");
          }}
        />
      )}

      {/* Item Detail Sheet */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="animate-slide-up flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              {detailItem.photo_url ? (
                <img
                  src={viaProxy(detailItem.photo_url)}
                  alt={detailItem.name}
                  className="h-56 w-full object-cover sm:h-64"
                />
              ) : (
                <div className="flex h-44 w-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white/10 text-orange-300">
                    <UtensilsCrossed className="h-10 w-10" />
                  </div>
                </div>
              )}
              <div className="absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-white/70 sm:hidden" />
              <button
                onClick={() => setDetailItem(null)}
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md hover:bg-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 pb-5 pt-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-extrabold tracking-tight">
                  {detailItem.name}
                </h2>
                <span className="shrink-0 text-xl font-black text-orange-600">
                  {formatMoney(detailItem.price)}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {detailItem.category_id && categoryNameMap.get(detailItem.category_id) && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                    {categoryNameMap.get(detailItem.category_id)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700">
                  <Clock className="h-3 w-3" />
                  Freshly prepared
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                  <Check className="h-3 w-3" />
                  Available now
                </span>
              </div>

              {canOrder ? (
                <>
                  <label className="mt-5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Note for the chef
                  </label>
                  <input
                    type="text"
                    value={detailNote}
                    onChange={(e) => setDetailNote(e.target.value)}
                    placeholder="e.g. less spicy, no onions"
                    maxLength={200}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base outline-none transition focus:border-orange-400 focus:bg-white sm:text-sm"
                  />

                  <div className="mt-5 flex items-center gap-3">
                    <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-1">
                      <button
                        onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-[28px] text-center text-sm font-extrabold">
                        {detailQty}
                      </span>
                      <button
                        onClick={() => setDetailQty((q) => Math.min(50, q + 1))}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      onClick={confirmDetail}
                      className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-900/20 transition hover:bg-slate-800 active:scale-[0.99]"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      Add • {formatMoney(Number(detailItem.price) * detailQty)}
                    </button>
                  </div>
                </>
              ) : (
                <p className="mt-5 rounded-xl bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900">
                  Ordering unlocks as soon as staff opens {table.label}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cart Sheet */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="animate-slide-up flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold">Your Order</h2>
                <p className="text-xs text-slate-500">
                  {restaurant.name} • {table.label}
                </p>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close cart"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {cartEntries.length === 0 ? (
                <div className="py-10 text-center">
                  <ShoppingBag className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-sm font-bold text-slate-700">Your cart is empty</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Tap any dish to add it.
                  </p>
                </div>
              ) : (
                cartEntries.map(({ item, quantity, note }) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <div className="flex items-center gap-3">
                      {item.photo_url ? (
                        <img
                          src={viaProxy(item.photo_url)}
                          alt={item.name}
                          className="h-12 w-12 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-slate-500">
                          <UtensilsCrossed className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs font-bold text-slate-600">
                          {formatMoney(Number(item.price) * quantity)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(item.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100"
                          aria-label={quantity === 1 ? "Remove item" : "Decrease quantity"}
                        >
                          {quantity === 1 ? (
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          ) : (
                            <Minus className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <span className="min-w-[20px] text-center text-xs font-bold">
                          {quantity}
                        </span>
                        <button
                          onClick={() => updateQty(item.id, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={note}
                      onChange={(e) => updateNote(item.id, e.target.value)}
                      placeholder="Optional note (e.g. less spicy, no onions)"
                      maxLength={200}
                      className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-orange-400 sm:py-1.5 sm:text-xs"
                    />
                  </div>
                ))
              )}

              {cartEntries.length > 0 && (
                <div className="pt-2">
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Choose payment
                  </label>
                  <div className="space-y-2">
                    {PAYMENT_OPTIONS.map((opt) => {
                      const selected = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPaymentMethod(opt.id)}
                          className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                            selected
                              ? "border-slate-900 bg-slate-900 text-white shadow-md"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              selected ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {opt.icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold">{opt.title}</span>
                            <span
                              className={`block text-[11px] ${
                                selected ? "text-slate-300" : "text-slate-500"
                              }`}
                            >
                              {opt.sub}
                            </span>
                          </span>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              selected ? "border-orange-400" : "border-slate-300"
                            }`}
                          >
                            {selected && <span className="h-2.5 w-2.5 rounded-full bg-orange-400" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 px-5 py-4">
              <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {cartCount} item{cartCount === 1 ? "" : "s"}
                </span>
                <span>{formatMoney(cartTotal)}</span>
              </div>
              <div className="mb-3 flex items-center justify-between text-base font-extrabold">
                <span>Total</span>
                <span className="text-lg text-orange-600">{formatMoney(cartTotal)}</span>
              </div>
              <button
                type="button"
                disabled={submitting || cartEntries.length === 0}
                onClick={submitOrder}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Sending to Kitchen..." : "Place Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
