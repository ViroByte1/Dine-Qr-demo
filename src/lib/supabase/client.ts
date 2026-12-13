"use client";

// DEMO: the real app talks to Supabase here; the demo uses an in-browser database.
import { createDemoClient } from "@/demo/db";

export function isSupabaseConfigured(): boolean {
  return true;
}

export function createClient() {
  return createDemoClient();
}
