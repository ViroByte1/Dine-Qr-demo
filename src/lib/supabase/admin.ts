// DEMO: "service role" client = the same in-browser database.
import { createDemoClient } from "@/demo/db";

export function createAdminClient() {
  return createDemoClient();
}
