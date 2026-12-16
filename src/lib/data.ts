import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Option, OptionKind, TeamMember } from "./types";

export interface Lookups {
  options: Record<OptionKind, Option[]>;
  /** Every option including hidden ones, for showing labels on old records. */
  optionLabel: (id: string | null | undefined) => string;
  team: TeamMember[];
  activeTeam: TeamMember[];
  memberName: (id: string | null | undefined) => string;
}

export const getLookups = cache(async (): Promise<Lookups> => {
  const supabase = await createClient();
  const [{ data: options }, { data: team }] = await Promise.all([
    supabase.from("options").select("id, kind, label, code, sort_order, active").order("sort_order").order("label"),
    supabase.from("team_members").select("id, email, full_name, role, active, user_id").order("full_name"),
  ]);
  const all = (options ?? []) as Option[];
  const grouped = { city: [], parent_company: [], category: [], lead_source: [], lost_reason: [], segment: [] } as Record<
    OptionKind,
    Option[]
  >;
  for (const o of all) if (o.active) grouped[o.kind].push(o);
  const byId = new Map(all.map((o) => [o.id, o.label]));
  const members = (team ?? []) as TeamMember[];
  const memberById = new Map(members.map((m) => [m.id, m.full_name]));
  return {
    options: grouped,
    optionLabel: (id) => (id ? (byId.get(id) ?? "—") : "—"),
    team: members,
    activeTeam: members.filter((m) => m.active),
    memberName: (id) => (id ? (memberById.get(id) ?? "—") : "—"),
  };
});

export const toSelect = (list: { id: string; label?: string; full_name?: string }[]) =>
  list.map((o) => ({ value: o.id, label: o.label ?? o.full_name ?? "" }));
