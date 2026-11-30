"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath, revalidateTag } from "next/cache";
import { isAdmin } from "@/lib/adminAuth";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNAUTHORIZED = { success: false, error: "Not authorised. Please log in again." };

function refreshInquiries() {
  revalidatePath("/admin/inquiries");
  // Sidebar badge and dashboard counts.
  revalidateTag("dashboard-stats");
}

export async function getAllInquiries() {
  if (!(await isAdmin())) return [];

  const supabase = createAdminClient();
  const { data } = await supabase.from("inquiries").select("*").order("created_at", { ascending: false });
  return data || [];
}

export async function resolveInquiry(id, isResolved) {
  if (!(await isAdmin())) return UNAUTHORIZED;
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) return { success: false, error: "Invalid inquiry." };

  const supabase = createAdminClient();
  const { error } = await supabase.from("inquiries").update({ is_resolved: Boolean(isResolved) }).eq("id", id);
  if (error) {
    console.error("Update inquiry failed:", error);
    return { success: false, error: "Failed to update inquiry." };
  }
  refreshInquiries();
  return { success: true };
}

export async function deleteInquiry(id) {
  if (!(await isAdmin())) return UNAUTHORIZED;
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) return { success: false, error: "Invalid inquiry." };

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.from("inquiries").delete().eq("id", id).select("id");
    if (error) {
      console.error("Delete inquiry failed:", error);
      return { success: false, error: "Failed to delete inquiry." };
    }
    if (!data?.length) return { success: false, error: "Inquiry not found." };
  } catch (e) {
    console.error("Delete inquiry failed:", e);
    return { success: false, error: "Failed to delete inquiry." };
  }

  refreshInquiries();
  return { success: true };
}
