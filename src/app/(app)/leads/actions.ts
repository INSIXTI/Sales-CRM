"use server";

import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function updateCompanyNotes(id: string, notes: string) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("companies").update({ notes: notes || null }).eq("id", id);
  revalidatePath("/leads");
}

export async function updateLeadTier(id: string, lead_tier: string) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("companies").update({ lead_tier: lead_tier || null }).eq("id", id);
  revalidatePath("/leads");
}

export async function updateSourceLists(id: string, source_lists: string[]) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("companies").update({ source_lists }).eq("id", id);
  revalidatePath("/leads");
}

export async function updateDealStage(dealId: string, stage: string) {
  await requireAdmin();
  const supabase = await createClient();

  // Build update — extra fields required by DB constraints
  const update: Record<string, unknown> = { stage };

  if (stage === "nurture") {
    // deals_nurture_needs_revisit: revisit_date required
    const d = new Date();
    d.setDate(d.getDate() + 30);
    update.revisit_date = d.toISOString().split("T")[0];
  } else if (!["won", "lost"].includes(stage)) {
    // deals_open_needs_next_step: next_step + next_follow_up required
    const { data: deal } = await supabase
      .from("deals")
      .select("next_step, next_follow_up")
      .eq("id", dealId)
      .single();
    if (!deal?.next_step?.trim()) {
      update.next_step = "Follow up";
    }
    if (!deal?.next_follow_up) {
      const f = new Date();
      f.setDate(f.getDate() + 7);
      update.next_follow_up = f.toISOString().split("T")[0];
    }
  }

  const { error } = await supabase.from("deals").update(update).eq("id", dealId);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function updateDealOwner(dealId: string, owner_id: string) {
  if (!owner_id) return;
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("deals").update({ owner_id }).eq("id", dealId);
  revalidatePath("/leads");
}

export async function updateDealNextStep(dealId: string, next_step: string, next_follow_up: string) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("deals").update({
    next_step: next_step || null,
    next_follow_up: next_follow_up || null,
  }).eq("id", dealId);
  revalidatePath("/leads");
}
