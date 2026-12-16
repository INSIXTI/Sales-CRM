import type { PostgrestError } from "@supabase/supabase-js";

const FRIENDLY: Record<string, string> = {
  companies_name_key: "A brand with this name already exists.",
  companies_domain_key: "Another brand already uses this website.",
  companies_instagram_key: "Another brand already uses this Instagram handle.",
  contact_phones_number_key: "This phone number is already saved on another contact.",
  contacts_email_key: "This email is already saved on another contact.",
  deals_one_open_per_company: "This brand already has an open deal. Close it (Won or Lost) before starting a new one.",
  deals_lost_needs_reason: "Pick a lost reason before moving the deal to Lost.",
  deals_nurture_needs_revisit: "Set a revisit date before moving the deal to Nurture.",
  deals_open_needs_next_step: "Add a next step and a follow-up date.",
  options_kind_label_key: "That value is already in the list.",
  team_members_email_key: "That email is already on the team.",
  contact_phones_phone_e164_check: "That phone number isn't valid.",
  contacts_email_check: "That email address isn't valid.",
};

/** Turns a database error into a sentence a rep can act on. */
export function friendlyError(error: PostgrestError | { message: string; code?: string } | null): string | null {
  if (!error) return null;
  for (const [constraint, text] of Object.entries(FRIENDLY)) {
    if (error.message.includes(constraint)) return text;
  }
  if (error.code === "42501" || error.message.includes("row-level security")) {
    return "You don't have permission to do that.";
  }
  return "Something went wrong: " + error.message;
}

export type ActionState = { error?: string | null; ok?: boolean; message?: string };
