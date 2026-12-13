import { NextResponse } from "next/server";

// Server-side redirect so the WhatsApp number never appears on the site, in its JavaScript or in this repo.
// Set WHATSAPP_NUMBER (international format, digits only) in Vercel → Project → Settings → Environment Variables,
// and in .env.local for local runs. Without it, the button falls back to email.
const NUMBER = (process.env.WHATSAPP_NUMBER || "").replace(/\D/g, "");
const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@virobyte.com";
const MESSAGE = "Hi Virobyte! I tried the DineQR demo and would like a free pilot for my restaurant.";

export function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("text") || MESSAGE;
  if (!NUMBER) {
    return NextResponse.redirect(`mailto:${EMAIL}?subject=${encodeURIComponent("DineQR demo")}&body=${encodeURIComponent(text)}`, 307);
  }
  return NextResponse.redirect(`https://wa.me/${NUMBER}?text=${encodeURIComponent(text)}`, 307);
}
