"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { str } from "@/lib/form";
import { SETUP_CODE_DAYS, newSetupCode } from "@/lib/setup-code";
import { setMemberPassword } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const done = () => {
  revalidatePath("/settings");
  revalidatePath("/companies", "layout");
};

export async function addOption(kind: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const labelText = str(fd, "label");
  if (!labelText) return { error: "Type a value first." };
  const supabase = await createClient();
  const { data: last } = await supabase.from("options").select("sort_order").eq("kind", kind).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("options").insert({ kind, label: labelText, sort_order: (last?.sort_order ?? 0) + 10 });
  if (error) return { error: friendlyError(error) };
  done();
  return { ok: true };
}

export async function renameOption(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const labelText = str(fd, "label");
  if (!labelText) return { error: "The name can't be empty." };
  const supabase = await createClient();
  const { error } = await supabase.from("options").update({ label: labelText }).eq("id", id);
  if (error) return { error: friendlyError(error) };
  done();
  return { ok: true };
}

/** Options are hidden rather than deleted so old records keep their label. */
export async function toggleOption(id: string, active: boolean) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("options").update({ active }).eq("id", id);
  done();
}

export async function addMember(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const email = str(fd, "email")?.toLowerCase();
  const fullName = str(fd, "full_name");
  if (!email || !fullName) return { error: "Name and email are required." };
  const domain = process.env.NEXT_PUBLIC_GOOGLE_WORKSPACE_DOMAIN ?? "insixti.com";
  if (!email.endsWith("@" + domain)) return { error: `Use an @${domain} Google account.` };
  const supabase = await createClient();
  const setup = newSetupCode();
  const { error } = await supabase.from("team_members").insert({
    email,
    full_name: fullName,
    role: str(fd, "role") ?? "rep",
    setup_code_hash: setup.hash,
    setup_code_expires_at: setup.expiresAt,
  });
  if (error) return { error: friendlyError(error) };
  done();
  return { ok: true, message: setupMessage(fullName, setup.code) };
}

const setupMessage = (name: string, code: string) =>
  `Setup code for ${name}: ${code}. Send it to them privately. They enter it under “Set up my account” on the sign-in page. It works for ${SETUP_CODE_DAYS} days and is shown only once.`;

export async function newCodeFor(memberId: string): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const setup = newSetupCode();
  const { data, error } = await supabase
    .from("team_members")
    .update({ setup_code_hash: setup.hash, setup_code_expires_at: setup.expiresAt })
    .eq("id", memberId)
    .is("user_id", null)
    .select("full_name")
    .single();
  if (error) return { error: friendlyError(error) };
  return { ok: true, message: setupMessage(data.full_name, setup.code) };
}

export async function updateMember(id: string, fd: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const role = str(fd, "role");
  const active = str(fd, "active") === "true";
  // Never let the last admin lock everyone out.
  if (id === me.id && (role !== "admin" || !active)) return;
  await supabase.from("team_members").update({ role, active }).eq("id", id);
  done();
}

/** Admin sets a temporary password for a teammate (first login or forgotten password). */
export async function setPasswordFor(email: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const password = (fd.get("password") as string | null) ?? "";
  const problem = await setMemberPassword(email, password);
  if (problem) return { error: problem };
  done();
  return { ok: true, message: "Password set. Share it with them privately." };
}
