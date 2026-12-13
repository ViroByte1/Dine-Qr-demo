"use client";

import { revalidatePath } from "@/demo/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validatePhoneNumber } from "@/lib/validation";

export async function updateMyProfileAction(input: {
  fullName: string;
  email: string;
  newPassword?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Unauthorized: Please sign in." };
  }

  const cleanName = input.fullName.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPass = (input.newPassword || "").trim();

  if (!cleanName || !cleanEmail) {
    return { ok: false, error: "Full name and email are required." };
  }

  if (cleanPass && cleanPass.length < 6) {
    return { ok: false, error: "New password must be at least 6 characters." };
  }

  const admin = createAdminClient();

  const { data: currentProfile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (currentProfile?.role === "owner" && cleanPass) {
    return {
      ok: false,
      error: "Owners cannot change their password here. Contact Super Admin.",
    };
  }

  const authUpdate: {
    email?: string;
    email_confirm?: boolean;
    password?: string;
    user_metadata: { full_name: string };
  } = {
    user_metadata: { full_name: cleanName },
  };

  if (cleanEmail !== (user.email || "").toLowerCase()) {
    authUpdate.email = cleanEmail;
    authUpdate.email_confirm = true;
  }

  if (cleanPass) {
    authUpdate.password = cleanPass;
  }

  const { error: authErr } = await admin.auth.admin.updateUserById(
    user.id,
    authUpdate
  );

  if (authErr) {
    return { ok: false, error: authErr.message };
  }

  const { data: updatedProfile, error: profErr } = await admin
    .from("profiles")
    .update({
      full_name: cleanName,
      email: cleanEmail,
    })
    .eq("id", user.id)
    .select()
    .single();

  if (profErr) {
    return { ok: false, error: profErr.message };
  }

  revalidatePath("/owner");
  revalidatePath("/kitchen");
  revalidatePath("/admin");

  return { ok: true, profile: updatedProfile };
}

export async function updateOwnRestaurantAction(input: {
  restaurantId: string;
  name: string;
  address: string;
  phone: string;
  wifiName?: string;
  wifiPassword?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Unauthorized: Please sign in." };
  }

  const cleanName = input.name.trim();
  if (!cleanName) {
    return { ok: false, error: "Restaurant name is required." };
  }

  const phoneErr = validatePhoneNumber(input.phone, false);
  if (phoneErr) {
    return { ok: false, error: phoneErr };
  }

  // Verify caller owns this restaurant (or is super_admin)
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, restaurant_id")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return { ok: false, error: "Profile not found." };
  }

  let allowed =
    profile.role === "super_admin" ||
    profile.restaurant_id === input.restaurantId;

  if (!allowed) {
    const { data: link } = await supabase
      .from("owner_restaurants")
      .select("restaurant_id")
      .eq("user_id", user.id)
      .eq("restaurant_id", input.restaurantId)
      .maybeSingle();
    allowed = Boolean(link);
  }

  if (!allowed) {
    return { ok: false, error: "Forbidden: You do not own this restaurant." };
  }

  const updatePayload: Record<string, string | null> = {
    name: cleanName,
    address: input.address.trim() || null,
    phone: input.phone.trim() || null,
  };
  if (input.wifiName !== undefined) {
    const wifiName = input.wifiName.trim().slice(0, 64);
    updatePayload.wifi_name = wifiName || null;
    updatePayload.wifi_password = wifiName
      ? (input.wifiPassword ?? "").trim().slice(0, 64) || null
      : null;
  }

  const admin = createAdminClient();
  const runUpdate = (payload: Record<string, string | null>) =>
    admin
      .from("restaurants")
      .update(payload)
      .eq("id", input.restaurantId)
      .select()
      .single();

  let { data: updated, error } = await runUpdate(updatePayload);

  // Database without migration v4: still save the basic details when WiFi is blank.
  if (error && /wifi_(name|password)/.test(error.message) && !updatePayload.wifi_name) {
    delete updatePayload.wifi_name;
    delete updatePayload.wifi_password;
    ({ data: updated, error } = await runUpdate(updatePayload));
  }

  if (error) {
    if (/wifi_(name|password)/.test(error.message)) {
      return {
        ok: false,
        error:
          "WiFi settings need the latest database update. Run supabase/migration_v4_guest_services.sql in the Supabase SQL Editor.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/owner");
  revalidatePath("/kitchen");
  revalidatePath("/admin");

  return { ok: true, restaurant: updated };
}
