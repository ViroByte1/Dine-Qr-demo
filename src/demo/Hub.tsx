"use client";

import Link from "next/link";
import { useEffect, useState, type SyntheticEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  ChefHat,
  Crown,
  ExternalLink,
  MessageCircle,
  Mail,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Store,
} from "lucide-react";
import { getDb, resetDemo } from "./db";
import { DEMO_GUEST_PATH } from "./seed";
import { setSimEnabled, simEnabled } from "./simulator";

const CONTACT_URL = process.env.NEXT_PUBLIC_CONTACT_URL; // e.g. booking form / Linktree
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@virobyte.com";
const MAIL_HREF = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("DineQR free pilot")}&body=${encodeURIComponent("Hi Virobyte team,\n\nI tried the DineQR demo and would like a free pilot.\n\nRestaurant name:\nCity:\nNumber of branches:\nPhone:\n")}`;

const PORTALS = [
  {
    href: "/kitchen?as=kitchen",
    icon: ChefHat,
    title: "Kitchen Display",
    who: "Kitchen staff",
    text: "New tickets ring with a bell or voice alert. Tap Preparing → Ready → Completed, open or close tables, answer waiter calls.",
    tone: "from-slate-900 to-slate-700",
  },
  {
    href: "/owner?as=owner",
    icon: Crown,
    title: "Owner Dashboard",
    who: "Restaurant owner · 3 branches",
    text: "Live sales per branch, cash / card / Apple & Google Pay split, menu editor, QR printing, staff logins and price-change alerts.",
    tone: "from-orange-600 to-amber-500",
  },
  {
    href: "/owner?as=manager",
    icon: Store,
    title: "Branch Manager",
    who: "Locked to one branch",
    text: "Runs the Dubai Marina branch only: menu, tables, sales and receipts. Their edits show up as alerts for the owner.",
    tone: "from-emerald-600 to-teal-500",
  },
  {
    href: "/admin?as=admin",
    icon: ShieldCheck,
    title: "Super Admin",
    who: "Platform (you, the provider)",
    text: "Onboard restaurants, add branches, track monthly fees: paid, pending and overdue, and suspend accounts.",
    tone: "from-indigo-600 to-violet-500",
  },
];

// The hero phone shows the guest page at a real phone width (390px), scaled down to fit
// the 280×590 screen, so text lays out like on a phone instead of wrapping word by word.
const PHONE_SCREEN = { w: 280, h: 590 };
const PHONE_VIEWPORT = 390;
const PHONE_SCALE = PHONE_SCREEN.w / PHONE_VIEWPORT;

// Same-origin iframe: hide its desktop scrollbar so the mockup looks like a phone (still scrolls).
function hidePhoneScrollbar(e: SyntheticEvent<HTMLIFrameElement>) {
  const doc = e.currentTarget.contentDocument;
  if (!doc) return;
  const style = doc.createElement("style");
  style.textContent = "html,body{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}";
  doc.head.appendChild(style);
}

export default function Hub() {
  const [origin, setOrigin] = useState("");
  const [live, setLive] = useState(true);

  useEffect(() => {
    getDb();
    const t = setTimeout(() => {
      setOrigin(window.location.origin);
      setLive(simEnabled());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const guestUrl = origin + DEMO_GUEST_PATH;

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#fff7ed,_#f8fafc_55%)]">
      {/* Top bar */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-white shadow-lg shadow-orange-500/30">
            <QrCode className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-lg font-extrabold tracking-tight text-slate-900">DineQR</p>
            <p className="text-[11px] font-medium text-slate-500">a Virobyte product</p>
          </div>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
          <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-emerald-500" : "bg-slate-400"}`} />
          Live demo · no login
        </span>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16">
        {/* Hero */}
        <section className="grid items-center gap-10 py-6 lg:grid-cols-[1.1fr_0.9fr] lg:py-10">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-orange-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange-700">
              <Bell className="h-3.5 w-3.5" /> Urban Ember is open right now
            </p>
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-slate-900 sm:text-5xl">
              Scan. Order. Serve.
              <span className="block text-orange-600">See a full restaurant run on DineQR.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
              Guests place orders automatically
              every ~40 seconds, so the kitchen rings and sales move while you watch. Jump into any role below.
              Nothing you do here affects a real restaurant.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={DEMO_GUEST_PATH}
                className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/30 hover:bg-orange-600"
              >
                <Smartphone className="h-4 w-4" /> Order as a guest
              </Link>
              <a
                href="/kitchen?as=kitchen"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                <ChefHat className="h-4 w-4" /> Open kitchen screen <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>
            </div>
            <ol className="mt-7 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
              {[
                "Open the Kitchen screen in a new tab (turn sound on)",
                "Scan the QR with your phone and place an order",
                "Hear the kitchen ring, then mark it Preparing → Ready",
                "Watch the guest's order tracker and the owner's sales update",
              ].map((s, i) => (
                <li key={s} className="flex gap-2.5 rounded-xl bg-white/70 p-3 ring-1 ring-slate-200">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500 text-xs font-bold text-white">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>

          {/* Phone + QR */}
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-end sm:justify-center">
            <div className="hidden overflow-hidden rounded-[2.6rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl sm:block" style={{ width: 300, height: 610 }}>
              <div className="h-full w-full overflow-hidden rounded-[1.9rem] bg-white">
                {origin && (
                  <iframe
                    title="Guest menu"
                    src={DEMO_GUEST_PATH}
                    onLoad={hidePhoneScrollbar}
                    className="origin-top-left border-0 bg-white"
                    style={{
                      width: PHONE_VIEWPORT,
                      height: PHONE_SCREEN.h / PHONE_SCALE,
                      transform: `scale(${PHONE_SCALE})`,
                    }}
                  />
                )}
              </div>
            </div>
            <div className="hidden w-56 rounded-3xl bg-white p-5 text-center shadow-xl ring-1 ring-slate-200 sm:block">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Table 3 · Dubai Marina</p>
              <div className="mx-auto my-3 flex h-40 w-40 items-center justify-center rounded-2xl bg-slate-50 p-2">
                {origin ? <QRCodeSVG value={guestUrl} size={144} fgColor="#0f172a" /> : null}
              </div>
              <p className="text-sm font-bold text-slate-900">Scan with your phone camera</p>
              <p className="mt-1 text-xs text-slate-500">No app needed. Opens the live menu.</p>
            </div>
          </div>
        </section>

        {/* Portals */}
        <section className="mt-6">
          <h2 className="text-xl font-extrabold text-slate-900">Every screen, one click away</h2>
          <p className="mt-1 text-sm text-slate-500">Open them in separate tabs. They stay in sync in real time.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PORTALS.map((p) => (
              <a
                key={p.href}
                href={p.href}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-1 hover:shadow-xl"
              >
                <div className={`bg-gradient-to-br ${p.tone} p-5 text-white`}>
                  <p.icon className="h-7 w-7" />
                  <p className="mt-3 text-lg font-extrabold">{p.title}</p>
                  <p className="text-xs font-medium text-white/80">{p.who}</p>
                </div>
                <p className="flex-1 p-5 text-sm leading-relaxed text-slate-600">{p.text}</p>
                <span className="flex items-center gap-1.5 px-5 pb-5 text-sm font-bold text-orange-600">
                  Open <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Feature strip */}
        <section className="mt-10 grid gap-4 rounded-3xl bg-slate-900 p-6 text-white sm:grid-cols-3">
          {[
            { icon: Smartphone, t: "No app for guests", d: "Menu with photos, chef notes, live order tracking, call waiter, rate the meal." },
            { icon: Bell, t: "Kitchen never misses", d: "Bell or voice alert on every order, big table labels, 1-tap receipts." },
            { icon: BarChart3, t: "Owner sees every rupee", d: "Live sales by branch and payment method, daily reports, staff role control." },
          ].map((f) => (
            <div key={f.t} className="flex gap-3">
              <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
              <div>
                <p className="font-bold">{f.t}</p>
                <p className="text-sm text-slate-400">{f.d}</p>
              </div>
            </div>
          ))}
        </section>

        {/* CTA + controls */}
        <section className="mt-10 flex flex-col items-start justify-between gap-6 rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 p-7 text-white shadow-xl sm:flex-row sm:items-center">
          <div>
            <p className="text-2xl font-black">Want DineQR in your restaurant?</p>
            <p className="mt-1 text-sm text-white/85">30-day free pilot for our first 10 restaurants. We set up your menu, print your QR cards and train your staff.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={MAIL_HREF}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-orange-700 hover:bg-orange-50"
            >
              <Mail className="h-4 w-4" /> {CONTACT_EMAIL}
            </a>
            <a
              href="/whatsapp"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp us
            </a>
            {CONTACT_URL && (
              <a href={CONTACT_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800">
                Book a free pilot <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </section>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <p>Demo data lives only in your browser and refreshes daily. © Virobyte · <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-orange-600 hover:underline">{CONTACT_EMAIL}</a></p>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setSimEnabled(!live);
                setLive(!live);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              {live ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {live ? "Pause simulated guests" : "Resume simulated guests"}
            </button>
            <button
              onClick={() => {
                if (confirm("Reset the demo to fresh sample data?")) {
                  resetDemo();
                  window.location.reload();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset demo
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}
