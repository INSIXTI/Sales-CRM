"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { BrandSpec } from "@/lib/types";

// Field labels shown in the changelog
const FIELD_LABELS: Record<string, string> = {
  sales_owner_id: "Sales owner",
  agreed_date: "Agreed date",
  myshopify_domain: "Myshopify domain",
  regions: "Regions",
  brand_approval_contact: "Brand approval contact",
  vertical_60min: "60-min vertical",
  vertical_60min_tech: "60-min tech contact",
  vertical_3hour: "3-hour vertical",
  vertical_3hour_tech: "3-hour tech contact",
  vertical_sameday: "Same-day vertical",
  vertical_sameday_tech: "Same-day tech contact",
  charges_notes: "Agreed charges",
  d1_creator: "D1 — who creates storefront",
  d2_manages_checkout: "D2 — Insixti manages checkout",
  d3_values_by: "D3 — who adds fulfillment values",
  d4_theme_changes: "D4 — allow theme changes",
  d5_approval: "D5 — theme approval contact",
  warehouse_names: "Warehouse names (60-min)",
  brand_pickup_address: "Brand pickup address",
  cod_60min: "COD (60-min)",
  cod_3hour: "COD (3-hour)",
  cod_sameday: "COD (same-day)",
  jira_ticket: "Jira ticket",
  status: "Status",
  notes: "Notes",
};

function str(v: unknown): string {
  return v == null ? "" : String(v);
}

async function logChanges(
  specId: string,
  memberId: string,
  prev: Partial<BrandSpec>,
  next: Record<string, unknown>,
) {
  const supabase = await createClient();
  const entries = Object.entries(next)
    .filter(([k, v]) => str(prev[k as keyof BrandSpec]) !== str(v))
    .map(([k, v]) => ({
      spec_id: specId,
      changed_by: memberId,
      field_label: FIELD_LABELS[k] ?? k,
      old_value: str(prev[k as keyof BrandSpec]) || null,
      new_value: str(v) || null,
    }));
  if (entries.length) await supabase.from("brand_spec_changelog").insert(entries);
}

/** Ensure a brand_spec row exists for this company (creates if missing). */
export async function ensureSpec(companyId: string, dealId: string | null) {
  const member = await requireMember();
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("brand_specs")
    .select("id")
    .eq("company_id", companyId)
    .maybeSingle();
  if (existing) return existing.id as string;
  const { data, error } = await supabase
    .from("brand_specs")
    .insert({ company_id: companyId, deal_id: dealId, created_by: member.id })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Save Part A fields. */
export async function savePartA(_prev: unknown, fd: FormData) {
  const member = await requireMember();
  const supabase = await createClient();
  const specId = fd.get("spec_id") as string;
  const { data: prev } = await supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>();
  const next = {
    sales_owner_id: (fd.get("sales_owner_id") as string) || null,
    agreed_date: (fd.get("agreed_date") as string) || null,
    myshopify_domain: (fd.get("myshopify_domain") as string) || null,
    regions: (fd.get("regions") as string) || null,
    brand_approval_contact: (fd.get("brand_approval_contact") as string) || null,
    updated_at: new Date().toISOString(),
  };
  await supabase.from("brand_specs").update(next).eq("id", specId);
  if (prev) await logChanges(specId, member.id, prev, next);
  revalidatePath(`/companies/${prev?.company_id}`);
}

/** Save Part B fields. */
export async function savePartB(_prev: unknown, fd: FormData) {
  const member = await requireMember();
  const supabase = await createClient();
  const specId = fd.get("spec_id") as string;
  const { data: prev } = await supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>();
  const next = {
    vertical_60min: fd.get("vertical_60min") === "true",
    vertical_60min_tech: (fd.get("vertical_60min_tech") as string) || null,
    vertical_3hour: fd.get("vertical_3hour") === "true",
    vertical_3hour_tech: (fd.get("vertical_3hour_tech") as string) || null,
    vertical_sameday: fd.get("vertical_sameday") === "true",
    vertical_sameday_tech: (fd.get("vertical_sameday_tech") as string) || null,
    updated_at: new Date().toISOString(),
  };
  await supabase.from("brand_specs").update(next).eq("id", specId);
  if (prev) await logChanges(specId, member.id, prev, next);
  revalidatePath(`/companies/${prev?.company_id}`);
}

/** Save Part C fields. */
export async function savePartC(_prev: unknown, fd: FormData) {
  const member = await requireMember();
  const supabase = await createClient();
  const specId = fd.get("spec_id") as string;
  const { data: prev } = await supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>();
  const next = {
    charges_notes: (fd.get("charges_notes") as string) || null,
    updated_at: new Date().toISOString(),
  };
  await supabase.from("brand_specs").update(next).eq("id", specId);
  if (prev) await logChanges(specId, member.id, prev, next);
  revalidatePath(`/companies/${prev?.company_id}`);
}

/** Save Part D fields. */
export async function savePartD(_prev: unknown, fd: FormData) {
  const member = await requireMember();
  const supabase = await createClient();
  const specId = fd.get("spec_id") as string;
  const { data: prev } = await supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>();
  const next = {
    d1_creator: (fd.get("d1_creator") as string) || null,
    d2_manages_checkout: fd.get("d2_manages_checkout") ? fd.get("d2_manages_checkout") === "true" : null,
    d3_values_by: (fd.get("d3_values_by") as string) || null,
    d4_theme_changes: fd.get("d4_theme_changes") ? fd.get("d4_theme_changes") === "true" : null,
    d5_approval: (fd.get("d5_approval") as string) || null,
    updated_at: new Date().toISOString(),
  };
  await supabase.from("brand_specs").update(next).eq("id", specId);
  if (prev) await logChanges(specId, member.id, prev, next);
  revalidatePath(`/companies/${prev?.company_id}`);
}

/** Save Part E fields. */
export async function savePartE(_prev: unknown, fd: FormData) {
  const member = await requireMember();
  const supabase = await createClient();
  const specId = fd.get("spec_id") as string;
  const { data: prev } = await supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>();
  const next = {
    warehouse_names: (fd.get("warehouse_names") as string) || null,
    brand_pickup_address: (fd.get("brand_pickup_address") as string) || null,
    cod_60min: fd.get("cod_60min") ? fd.get("cod_60min") === "true" : null,
    cod_3hour: fd.get("cod_3hour") ? fd.get("cod_3hour") === "true" : null,
    cod_sameday: fd.get("cod_sameday") ? fd.get("cod_sameday") === "true" : null,
    updated_at: new Date().toISOString(),
  };
  await supabase.from("brand_specs").update(next).eq("id", specId);
  if (prev) await logChanges(specId, member.id, prev, next);
  revalidatePath(`/companies/${prev?.company_id}`);
}

/** Save Jira ticket + status + general notes. */
export async function saveMeta(_prev: unknown, fd: FormData) {
  const member = await requireMember();
  const supabase = await createClient();
  const specId = fd.get("spec_id") as string;
  const { data: prev } = await supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>();
  const next = {
    jira_ticket: (fd.get("jira_ticket") as string) || null,
    status: (fd.get("status") as string) || "draft",
    notes: (fd.get("notes") as string) || null,
    updated_at: new Date().toISOString(),
  };
  await supabase.from("brand_specs").update(next).eq("id", specId);
  if (prev) await logChanges(specId, member.id, prev, next);
  revalidatePath(`/companies/${prev?.company_id}`);
}

/** Toggle a checklist item on or off. */
export async function toggleChecklistItem(specId: string, companyId: string, listType: "sales" | "tech", key: string) {
  const member = await requireMember();
  const supabase = await createClient();
  const col = listType === "sales" ? "sales_checklist_done" : "tech_checklist_done";
  const { data: spec } = await supabase.from("brand_specs").select(col).eq("id", specId).single<Pick<BrandSpec, "sales_checklist_done" | "tech_checklist_done">>();
  if (!spec) return;
  const current: string[] = (spec as Record<string, string[]>)[col] ?? [];
  const isOn = current.includes(key);
  const next = isOn ? current.filter((k) => k !== key) : [...current, key];
  await supabase.from("brand_specs").update({ [col]: next, updated_at: new Date().toISOString() }).eq("id", specId);
  await supabase.from("brand_spec_changelog").insert({
    spec_id: specId,
    changed_by: member.id,
    field_label: listType === "sales" ? "Sales checklist" : "Tech checklist",
    old_value: isOn ? `✓ ${key}` : null,
    new_value: isOn ? null : `✓ ${key}`,
  });
  revalidatePath(`/companies/${companyId}`);
}
