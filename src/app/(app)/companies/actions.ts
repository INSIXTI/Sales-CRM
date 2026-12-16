"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { all, bool, followers, int, num, str } from "@/lib/form";
import { needsNextStep } from "@/lib/labels";
import { parsePhones } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import type { DealStage, DuplicateMatch } from "@/lib/types";

// ---------------------------------------------------------------------------
// Duplicate check (called while typing in the forms)
// ---------------------------------------------------------------------------
export async function checkDuplicates(input: {
  name?: string;
  website?: string;
  instagram?: string;
  phones?: string;
  excludeCompanyId?: string;
}): Promise<{ matches: DuplicateMatch[]; phoneErrors: string[] }> {
  await requireMember();
  const parsed = parsePhones(input.phones);
  const e164 = parsed.flatMap((p) => (p.e164 ? [p.e164] : []));
  const phoneErrors = parsed.flatMap((p) => (p.error ? [p.error] : []));
  const supabase = await createClient();
  const { data } = await supabase.rpc("find_duplicates", {
    p_name: input.name || null,
    p_website: input.website || null,
    p_instagram: input.instagram || null,
    p_phones: e164.length ? e164 : null,
    p_exclude_company: input.excludeCompanyId || null,
  });
  return { matches: (data ?? []) as DuplicateMatch[], phoneErrors };
}

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------
function companyFields(fd: FormData) {
  return {
    name: str(fd, "name"),
    website: str(fd, "website"),
    instagram_handle: str(fd, "instagram_handle"),
    follower_count: followers(fd, "follower_count"),
    parent_company_id: str(fd, "parent_company_id"),
    city_id: str(fd, "city_id"),
    category_id: str(fd, "category_id"),
    segment_id: str(fd, "segment_id"),
    lead_source_id: str(fd, "lead_source_id"),
    inventory_model: str(fd, "inventory_model"),
    delivery_setup: str(fd, "delivery_setup"),
    fit_flag: str(fd, "fit_flag"),
    notes: str(fd, "notes"),
  };
}

export async function createCompany(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const member = await requireMember();
  const company = companyFields(fd);
  if (!company.name) return { error: "Brand name is required." };
  if (str(fd, "follower_count") && company.follower_count == null) {
    return { error: "Follower count should be a number such as 53200 or 53.2K." };
  }

  const phones = parsePhones(str(fd, "contact_phones"));
  const badPhone = phones.find((p) => p.error);
  if (badPhone) return { error: badPhone.error };
  const contactName = str(fd, "contact_full_name");
  if (!contactName && (phones.length || str(fd, "contact_email"))) {
    return { error: "Add the contact's name, or clear the phone and email." };
  }

  const ownerId = str(fd, "owner_id") ?? member.id;
  const nextStep = str(fd, "next_step") ?? (contactName ? "First call" : "Find POC");
  const followUp = str(fd, "next_follow_up");
  if (!followUp) return { error: "Pick a next follow-up date." };

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_company_with_deal", {
    payload: {
      company: { ...company, served_city_ids: all(fd, "served_city_ids") },
      contact: contactName
        ? {
            full_name: contactName,
            designation: str(fd, "contact_designation"),
            role_type: str(fd, "contact_role_type"),
            email: str(fd, "contact_email"),
            has_whatsapp: bool(fd, "contact_has_whatsapp"),
            lead_source_id: str(fd, "contact_lead_source_id") ?? company.lead_source_id,
            phones: phones.map((p) => p.e164),
          }
        : null,
      deal: { owner_id: ownerId, next_step: nextStep, next_follow_up: followUp },
    },
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/companies");
  redirect(`/companies/${id}`);
}

export async function updateCompany(companyId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireMember();
  const company = companyFields(fd);
  if (!company.name) return { error: "Brand name is required." };
  const supabase = await createClient();

  const { data: current } = await supabase.from("companies").select("follower_count").eq("id", companyId).single();
  const followersChanged = current && current.follower_count !== company.follower_count;
  const { error } = await supabase
    .from("companies")
    .update({
      ...company,
      ...(followersChanged ? { followers_updated_at: new Date().toISOString().slice(0, 10) } : {}),
    })
    .eq("id", companyId);
  if (error) return { error: friendlyError(error) };

  const served = all(fd, "served_city_ids");
  await supabase.from("company_served_cities").delete().eq("company_id", companyId);
  if (served.length) {
    const { error: e2 } = await supabase
      .from("company_served_cities")
      .insert(served.map((city_id) => ({ company_id: companyId, city_id })));
    if (e2) return { error: friendlyError(e2) };
  }
  revalidatePath(`/companies/${companyId}`);
  return { ok: true, message: "Brand saved." };
}

// ---------------------------------------------------------------------------
// Deals
// ---------------------------------------------------------------------------
function readDeal(fd: FormData) {
  const stage = (str(fd, "stage") ?? "research") as DealStage;
  return {
    stage,
    owner_id: str(fd, "owner_id"),
    primary_contact_id: str(fd, "primary_contact_id"),
    next_step: str(fd, "next_step"),
    next_follow_up: str(fd, "next_follow_up"),
    service_interest: all(fd, "service_interest"),
    quoted_price_per_order: num(fd, "quoted_price_per_order"),
    expected_monthly_orders: int(fd, "expected_monthly_orders"),
    lost_reason_id: stage === "lost" ? str(fd, "lost_reason_id") : null,
    lost_note: stage === "lost" ? str(fd, "lost_note") : null,
    revisit_date: stage === "nurture" || stage === "lost" ? str(fd, "revisit_date") : null,
  };
}

function normaliseDeal(d: ReturnType<typeof readDeal>) {
  // A nurture deal's next follow-up is its revisit date, so it shows up in follow-up lists that day.
  if (d.stage === "nurture" && d.revisit_date) return { ...d, next_follow_up: d.revisit_date, next_step: d.next_step ?? "Revisit" };
  return d;
}

function dealFields(fd: FormData) {
  return normaliseDeal(readDeal(fd));
}

function validateDeal(d: ReturnType<typeof dealFields>): string | null {
  if (!d.owner_id) return "Every deal needs one owner.";
  if (needsNextStep(d.stage) && (!d.next_step || !d.next_follow_up)) return "Add a next step and a follow-up date.";
  if (d.stage === "lost" && !d.lost_reason_id) return "Pick a lost reason.";
  if (d.stage === "nurture" && !d.revisit_date) return "Set a revisit date for Nurture.";
  return null;
}

export async function updateDeal(dealId: string, companyId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireMember();
  const deal = dealFields(fd);
  const invalid = validateDeal(deal);
  if (invalid) return { error: invalid };
  const supabase = await createClient();
  const { error } = await supabase.from("deals").update(deal).eq("id", dealId);
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/companies");
  return { ok: true, message: "Deal saved." };
}

export async function startNewDeal(companyId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const member = await requireMember();
  const deal = { ...dealFields(fd), owner_id: str(fd, "owner_id") ?? member.id };
  const invalid = validateDeal(deal);
  if (invalid) return { error: invalid };
  const supabase = await createClient();
  const { error } = await supabase.from("deals").insert({ ...deal, company_id: companyId, created_by: member.id });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/companies/${companyId}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Contacts and phone numbers
// ---------------------------------------------------------------------------
function contactFields(fd: FormData) {
  return {
    full_name: str(fd, "full_name"),
    designation: str(fd, "designation"),
    role_type: str(fd, "role_type"),
    email: str(fd, "email"),
    has_whatsapp: bool(fd, "has_whatsapp"),
    left_company: bool(fd, "left_company") ?? false,
    lead_source_id: str(fd, "lead_source_id"),
    notes: str(fd, "notes"),
  };
}

export async function addContact(companyId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const member = await requireMember();
  const contact = contactFields(fd);
  if (!contact.full_name) return { error: "Contact name is required." };
  const phones = parsePhones(str(fd, "phones"));
  const bad = phones.find((p) => p.error);
  if (bad) return { error: bad.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .insert({ ...contact, company_id: companyId, created_by: member.id })
    .select("id")
    .single();
  if (error) return { error: friendlyError(error) };
  if (phones.length) {
    const { error: e2 } = await supabase
      .from("contact_phones")
      .insert(phones.map((p, i) => ({ contact_id: data.id, phone_e164: p.e164, is_primary: i === 0 })));
    if (e2) {
      await supabase.from("contacts").delete().eq("id", data.id);
      return { error: friendlyError(e2) };
    }
  }
  // A brand in Research moves to To contact once it has a POC.
  await supabase
    .from("deals")
    .update({ stage: "to_contact", primary_contact_id: data.id })
    .eq("company_id", companyId)
    .eq("stage", "research");
  revalidatePath(`/companies/${companyId}`);
  return { ok: true, message: "Contact added." };
}

export async function updateContact(contactId: string, companyId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireMember();
  const contact = contactFields(fd);
  if (!contact.full_name) return { error: "Contact name is required." };
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").update(contact).eq("id", contactId);
  if (error) return { error: friendlyError(error) };

  const newPhones = parsePhones(str(fd, "add_phones"));
  const bad = newPhones.find((p) => p.error);
  if (bad) return { error: bad.error };
  if (newPhones.length) {
    const { error: e2 } = await supabase
      .from("contact_phones")
      .insert(newPhones.map((p) => ({ contact_id: contactId, phone_e164: p.e164 })));
    if (e2) return { error: friendlyError(e2) };
  }
  if (contact.left_company) {
    await supabase.from("contact_phones").update({ status: "left_company" }).eq("contact_id", contactId);
  }
  revalidatePath(`/companies/${companyId}`);
  return { ok: true, message: "Contact saved." };
}

export async function setPhoneStatus(phoneId: string, companyId: string, fd: FormData) {
  await requireMember();
  const supabase = await createClient();
  await supabase.from("contact_phones").update({ status: str(fd, "status") }).eq("id", phoneId);
  revalidatePath(`/companies/${companyId}`);
}

export async function removePhone(phoneId: string, companyId: string) {
  await requireMember();
  const supabase = await createClient();
  await supabase.from("contact_phones").delete().eq("id", phoneId);
  revalidatePath(`/companies/${companyId}`);
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------
export async function logActivity(companyId: string, dealId: string | null, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const member = await requireMember();
  const type = str(fd, "type");
  if (!type) return { error: "Pick what kind of activity this was." };
  const occurred = str(fd, "occurred_at");
  const supabase = await createClient();
  const { error } = await supabase.from("activities").insert({
    company_id: companyId,
    deal_id: dealId,
    contact_id: str(fd, "contact_id"),
    type,
    outcome: str(fd, "outcome"),
    notes: str(fd, "notes"),
    occurred_at: occurred ? new Date(occurred + ":00+05:30").toISOString() : new Date().toISOString(),
    rep_id: member.id,
  });
  if (error) return { error: friendlyError(error) };

  // Optionally move the next follow-up in the same step.
  const nextStep = str(fd, "next_step");
  const nextFollowUp = str(fd, "next_follow_up");
  if (dealId && (nextStep || nextFollowUp)) {
    const patch: Record<string, string> = {};
    if (nextStep) patch.next_step = nextStep;
    if (nextFollowUp) patch.next_follow_up = nextFollowUp;
    const { error: e2 } = await supabase.from("deals").update(patch).eq("id", dealId);
    if (e2) return { error: friendlyError(e2) };
  }
  revalidatePath(`/companies/${companyId}`);
  return { ok: true, message: "Logged." };
}
