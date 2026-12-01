"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isReason, isTarget } from "@/lib/report-reasons";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReportState = { error?: string; done?: boolean };

/** A team member reports something. The admin sees it in Reports; 3 different reporters hide the item. */
export async function reportItem(_prev: ReportState, formData: FormData): Promise<ReportState> {
  await getCurrentMember();
  const targetType = formData.get("targetType");
  const targetId = String(formData.get("targetId") ?? "");
  const reason = formData.get("reason");
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000) || null;
  if (!isTarget(targetType) || !UUID.test(targetId)) return { error: "Something went wrong. Please try again." };
  if (!isReason(reason)) return { error: "Choose a reason." };
  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({ target_type: targetType, target_id: targetId, reason, note });
  if (error) {
    if (error.code === "23505") return { error: "You've already reported this. The admin will take a look." };
    console.error("report:", error.message);
    return { error: "Could not send the report. Has database update 0014 been run in Supabase?" };
  }
  revalidatePath("/admin/reports");
  return { done: true };
}
