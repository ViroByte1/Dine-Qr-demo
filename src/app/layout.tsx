import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import DemoBar from "@/demo/DemoBar";
import "./globals.css";

const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "DineQR Live Demo — QR Ordering, Kitchen Display & Owner Dashboard",
  description:
    "Try DineQR by Virobyte: scan-to-order menu, real-time kitchen display, owner sales dashboard and multi-branch admin. No login needed.",
  openGraph: {
    title: "DineQR Live Demo",
    description: "Scan. Order. Serve. Try the full restaurant system in your browser, no login needed.",
    images: ["/og.png"],
  },
};

export const viewport: Viewport = { themeColor: "#ea580c" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={grotesk.variable}>
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
        <DemoBar />
      </body>
    </html>
  );
}
