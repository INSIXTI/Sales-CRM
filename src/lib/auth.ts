import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { TeamMember } from "./types";

/** The signed-in team member, or a redirect to /login. Cached per request. */
export const requireMember = cache(async (): Promise<TeamMember> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: member } = await supabase
    .from("team_members")
    .select("id, email, full_name, role, active, user_id")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle<TeamMember>();
  if (!member) redirect("/auth/signout?reason=not_team");
  return member;
});

export async function requireAdmin(): Promise<TeamMember> {
  const member = await requireMember();
  if (member.role !== "admin") redirect("/");
  return member;
}
