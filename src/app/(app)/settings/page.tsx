import { Card, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { OPTION_KINDS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import type { Option, TeamMember } from "@/lib/types";
import { AddMemberForm, OptionList, TeamTable } from "./forms";

export default async function SettingsPage() {
  const me = await requireMember();
  const isAdmin = me.role === "admin";
  const supabase = await createClient();
  const [{ data: options }, { data: team }] = await Promise.all([
    supabase.from("options").select("*").order("sort_order").order("label"),
    supabase.from("team_members").select("*").order("active", { ascending: false }).order("full_name"),
  ]);
  const all = (options ?? []) as Option[];

  return (
    <>
      <PageHeader title="Settings" subtitle={isAdmin ? "Dropdown lists and team access." : "Only admins can change these."} />
      <div className="space-y-4">
        <Card title="Team">
          <p className="mb-3 text-sm text-slate-500">Only people listed here, and set to Active, can sign in.</p>
          <TeamTable team={(team ?? []) as TeamMember[]} meId={me.id} canEdit={isAdmin} />
          {isAdmin && <AddMemberForm />}
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          {OPTION_KINDS.map((k) => (
            <Card key={k.value} title={k.plural}>
              <OptionList kind={k.value} items={all.filter((o) => o.kind === k.value)} canEdit={isAdmin} />
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
