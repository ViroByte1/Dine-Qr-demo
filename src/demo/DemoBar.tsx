"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutGrid, Pause, Play, RotateCcw, Sparkles, X } from "lucide-react";
import { resetDemo } from "./db";
import { setSimEnabled, simEnabled, startSimulator } from "./simulator";

/** Small floating control shown on every demo screen. Also boots the order simulator. */
export default function DemoBar() {
  const pathname = usePathname();
  const isGuest = pathname.startsWith("/r/");
  const [embedded, setEmbedded] = useState(false);
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(true);

  useEffect(() => {
    startSimulator();
    const t = setTimeout(() => {
      setLive(simEnabled());
      setEmbedded(window.self !== window.top);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Guests (people scanning the QR) never see demo controls
  if (pathname === "/" || isGuest || embedded) return null;

  function toggle() {
    setSimEnabled(!live);
    setLive(!live);
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={`fixed z-[60] flex items-center gap-1.5 rounded-full bg-slate-950/90 px-3 py-2 text-xs font-bold text-white shadow-lg ring-1 ring-white/15 backdrop-blur ${
          "bottom-20 right-3 sm:bottom-4 sm:right-4"
        }`}
        aria-label="Demo controls"
      >
        <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-emerald-400" : "bg-slate-500"}`} />
        DEMO
      </button>
    );
  }

  return (
    <div className={`fixed z-[60] w-64 rounded-2xl bg-slate-950/95 p-3 text-white shadow-2xl ring-1 ring-white/15 backdrop-blur ${"bottom-20 right-3 sm:bottom-4 sm:right-4"}`}>
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-300">
          <Sparkles className="h-3.5 w-3.5" /> DineQR live demo
        </span>
        <button onClick={() => setOpen(false)} className="rounded-full p-1 hover:bg-white/10" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mb-3 text-[11px] leading-snug text-slate-400">
        Sample data in your browser only. Guests order automatically every ~40s.
      </p>
      <div className="grid gap-1.5">
        <button onClick={toggle} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/15">
          {live ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {live ? "Pause simulated guests" : "Resume simulated guests"}
        </button>
        <Link href="/" className="flex items-center gap-2 rounded-xl bg-orange-500 px-3 py-2 text-xs font-semibold hover:bg-orange-600">
          <LayoutGrid className="h-3.5 w-3.5" /> All demo screens
        </Link>
        <button
          onClick={() => {
            if (confirm("Reset the demo to fresh sample data?")) {
              resetDemo();
              window.location.reload();
            }
          }}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
        </button>
      </div>
    </div>
  );
}
