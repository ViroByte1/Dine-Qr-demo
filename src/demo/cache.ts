"use client";

export const REFRESH_EVENT = "dineqr-demo:refresh";

/** Stand-in for next/cache revalidatePath: asks the open page to reload its data. */
export function revalidatePath(_path?: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(REFRESH_EVENT));
}
