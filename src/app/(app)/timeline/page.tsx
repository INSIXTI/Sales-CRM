import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { TimelineClient } from "./timeline-client";
import type { Activity, BrandSpec, BrandSpecChangelog, Deal, JiraLink } from "@/lib/types";

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ company_id?: string }>;
}) {
  await requireMember();
  const { company_id } = await searchParams;
  const supabase = await createClient();
  const lookups = await getLookups();

  // All companies for the picker
  const { data: companiesData } = await supabase
    .from("companies")
    .select("id, name")
    .order("name");
  const companies = (companiesData ?? []) as { id: string; name: string }[];

  let spec: BrandSpec | null = null;
  let changelog: BrandSpecChangelog[] = [];
  let activities: Activity[] = [];
  let deals: Deal[] = [];
  let jiraLinks: JiraLink[] = [];

  // Fetch all Jira links across all brands for the work items panel
  const { data: allJiraLinks } = await supabase
    .from("brand_jira_links")
    .select("*")
    .order("added_at", { ascending: false });
  const allJira = (allJiraLinks ?? []) as JiraLink[];

  if (company_id) {
    const [specRes, activitiesRes, dealsRes, jiraRes] = await Promise.all([
      supabase.from("brand_specs").select("*").eq("company_id", company_id).maybeSingle<BrandSpec>(),
      supabase.from("activities").select("*").eq("company_id", company_id).order("occurred_at"),
      supabase.from("deals").select("*").eq("company_id", company_id).order("created_at"),
      supabase.from("brand_jira_links").select("*").eq("company_id", company_id).order("added_at", { ascending: false }),
    ]);
    spec = specRes.data;
    activities = (activitiesRes.data ?? []) as Activity[];
    deals = (dealsRes.data ?? []) as Deal[];
    jiraLinks = (jiraRes.data ?? []) as JiraLink[];

    if (spec) {
      const { data: cl } = await supabase
        .from("brand_spec_changelog")
        .select("*")
        .eq("spec_id", spec.id)
        .order("changed_at");
      changelog = (cl ?? []) as BrandSpecChangelog[];
    }
  }

  const memberNames = Object.fromEntries(lookups.team.map((m) => [m.id, m.full_name]));
  // Build a map of company_id → name for the work items panel
  const companyNameMap = Object.fromEntries(companies.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Brand Timeline" />
      <TimelineClient
        companies={companies}
        selectedId={company_id ?? null}
        spec={spec}
        changelog={changelog}
        activities={activities}
        deals={deals}
        jiraLinks={jiraLinks}
        allJiraLinks={allJira}
        companyNameMap={companyNameMap}
        memberNames={memberNames}
      />
    </>
  );
}
