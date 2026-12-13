import { NextResponse } from "next/server";

// Server-side redirect so the WhatsApp number never appears on the site or in its JavaScript.
// Override with the WHATSAPP_NUMBER environment variable (international format, digits only).
const NUMBER = process.env.WHATSAPP_NUMBER || "923451358416";
const MESSAGE = "Hi Virobyte! I tried the DineQR demo and would like a free pilot for my restaurant.";

export function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("text") || MESSAGE;
  return NextResponse.redirect(`https://wa.me/${NUMBER}?text=${encodeURIComponent(text)}`, 307);
}
