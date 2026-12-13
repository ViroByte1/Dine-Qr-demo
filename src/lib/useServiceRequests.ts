"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getDayStartIso } from "@/lib/utils";
import type { ServiceRequest } from "@/types/database";

/**
 * Today's table calls (waiter / bill) for one branch, kept live via realtime.
 * Before migration v4 is run the table does not exist; the hook then just returns [].
 */
export function useServiceRequests(restaurantId: string | null | undefined) {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);

  const refresh = useCallback(async () => {
    if (!restaurantId) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("service_requests")
      .select("*, table:tables(label)")
      .eq("restaurant_id", restaurantId)
      .gte("created_at", getDayStartIso())
      .order("created_at", { ascending: false })
      .limit(200);
    if (!error && data) setRequests(data as ServiceRequest[]);
  }, [restaurantId]);

  useEffect(() => {
    if (!restaurantId) return;
    const supabase = createClient();
    let live = false;
    const initial = setTimeout(() => {
      refresh();
    }, 0);
    const channel = supabase
      .channel(`owner-service-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => refresh()
      )
      .subscribe((status) => {
        const ok = status === "SUBSCRIBED";
        if (ok && !live) refresh();
        live = ok;
      });
    // Fallback when the live connection is blocked: refresh every 10s
    const timer = setInterval(() => {
      if (!live && document.visibilityState === "visible") refresh();
    }, 10000);
    return () => {
      clearInterval(timer);
      clearTimeout(initial);
      supabase.removeChannel(channel);
    };
  }, [restaurantId, refresh]);

  const resolve = useCallback(async (id: string) => {
    const supabase = createClient();
    const resolvedAt = new Date().toISOString();
    const { error } = await supabase
      .from("service_requests")
      .update({ status: "done", resolved_at: resolvedAt })
      .eq("id", id);
    if (!error) {
      setRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "done", resolved_at: resolvedAt } : r))
      );
    }
    return error?.message ?? null;
  }, []);

  return { requests, refresh, resolve };
}
