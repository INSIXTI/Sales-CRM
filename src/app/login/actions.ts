"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/errors";
import { str } from "@/lib/form";
import { hashSetupCode } from "@/lib/setup-code";
import { createAdminClient, setMemberPassword } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email")?.toLowerCase();
  const password = (fd.get("password") as string | null) ?? "";
  if (!email || !password) return { error: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Wrong email or password. First time here? Use “Set up my account”." };
  redirect("/");
}

/** First sign-in for someone an admin has added to the team: they choose their own password. */
export async function setUpAccount(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email")?.toLowerCase();
  const password = (fd.get("password") as string | null) ?? "";
  if (!email) return { error: "Enter your work email." };
  if (password !== fd.get("confirm")) return { error: "The two passwords don't match." };

  const code = str(fd, "code");
  if (!code) return { error: "Enter the setup code an admin gave you." };

  const admin = createAdminClient();
  const { data: member } = await admin
    .from("team_members")
    .select("id, user_id, setup_code_hash, setup_code_expires_at")
    .ilike("email", email)
    .maybeSingle();
  if (member?.user_id) return { error: "This account is already set up. Sign in, or ask an admin to reset your password." };
  const codeOk =
    member?.setup_code_hash === hashSetupCode(code) &&
    member.setup_code_expires_at != null &&
    new Date(member.setup_code_expires_at) > new Date();
  if (!codeOk) return { error: "That email and setup code don't match, or the code has expired. Ask an admin for a new code." };

  const problem = await setMemberPassword(email, password);
  if (problem) return { error: problem };
  await admin.from("team_members").update({ setup_code_hash: null, setup_code_expires_at: null }).eq("id", member.id);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Account created, but signing in failed. Try signing in." };
  redirect("/");
}
