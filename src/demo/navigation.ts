"use client";

// next/navigation, but router.refresh() reloads the demo page data
// (there is no server render to refresh in the demo).
import { useMemo } from "react";
import { useRouter as useNextRouter } from "next/navigation";
import { revalidatePath } from "./cache";

export * from "next/navigation";

export function useRouter() {
  const router = useNextRouter();
  return useMemo(() => ({ ...router, refresh: () => revalidatePath() }), [router]);
}
