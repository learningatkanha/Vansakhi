"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isTarget, type ReportTarget } from "@/lib/report-reasons";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABLE: Record<ReportTarget, string> = { observation: "observations", creation: "creations", question: "questions", exploration: "explorations" };

function target(formData: FormData): { type: ReportTarget; id: string } | null {
  const type = formData.get("type");
  const id = String(formData.get("id") ?? "");
  return isTarget(type) && UUID.test(id) ? { type, id } : null;
}

async function closeReports(type: ReportTarget, id: string, status: "dismissed" | "actioned", by: string) {
  await createAdminClient()
    .from("reports")
    .update({ status, resolved_at: new Date().toISOString(), resolved_by: by })
    .eq("target_type", type)
    .eq("target_id", id)
    .eq("status", "open");
}

/** The item is fine: close its reports and show it again if it was hidden. */
export async function dismissReports(formData: FormData) {
  const me = await requireAdmin();
  const t = target(formData);
  if (!t) return;
  await createAdminClient().from(TABLE[t.type]).update({ hidden_at: null }).eq("id", t.id);
  await closeReports(t.type, t.id, "dismissed", me.id);
  revalidatePath("/admin/reports");
}

/** Delete the reported item for good and close its reports. */
export async function deleteReported(formData: FormData) {
  const me = await requireAdmin();
  const t = target(formData);
  if (!t) return;
  const { error } = await createAdminClient().from(TABLE[t.type]).delete().eq("id", t.id);
  if (error) console.error("delete reported:", error.message);
  await closeReports(t.type, t.id, "actioned", me.id);
  revalidatePath("/admin/reports");
}

/** A photo held by the on-device check is fine: let everyone see it. */
export async function releasePhoto(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  await createAdminClient().from("media").update({ flagged_at: null }).eq("id", id);
  revalidatePath("/admin/reports");
}

/** Remove a held photo for good. (The file stays in storage, unlinked.) */
export async function deletePhoto(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const { error } = await createAdminClient().from("media").delete().eq("id", id);
  if (error) console.error("delete photo:", error.message);
  revalidatePath("/admin/reports");
}
