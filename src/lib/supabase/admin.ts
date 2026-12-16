import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client for the few things users can't do themselves: creating a login for an
 * invited team member and resetting passwords. Never import this into client components.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const MIN_PASSWORD = 8;

/** Creates the login for an invited team member, or sets a new password on an existing one. */
export async function setMemberPassword(email: string, password: string): Promise<string | null> {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  const admin = createAdminClient();
  const { data: member } = await admin
    .from("team_members")
    .select("id, user_id, active")
    .ilike("email", email)
    .maybeSingle();
  if (!member || !member.active) return "This email isn't on the Insixti sales team. Ask an admin to add it in Settings.";

  if (member.user_id) {
    const { error } = await admin.auth.admin.updateUserById(member.user_id, { password });
    return error ? error.message : null;
  }
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  return error ? error.message : null;
}
