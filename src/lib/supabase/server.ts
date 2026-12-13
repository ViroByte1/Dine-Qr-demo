// DEMO: server actions run in the browser against the in-browser database.
import { createDemoClient } from "@/demo/db";

export function isSupabaseEnvSet(): boolean {
  return true;
}

export async function createClient() {
  return createDemoClient();
}
