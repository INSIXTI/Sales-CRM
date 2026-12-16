"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { JiraLink } from "@/lib/types";

const JIRA_BASE = "https://insixti.atlassian.net";
const JIRA_KEY_RE = /^[A-Z]+-\d+$/;

// Jira Cloud custom field IDs (standard Atlassian Cloud)
const FIELDS = [
  "summary", "status", "assignee", "priority", "issuetype",
  "duedate", "labels", "parent",
  "customfield_10020", // Sprint
  "customfield_10016", // Story Points (classic boards)
  "customfield_10028", // Story Points (next-gen boards)
  "customfield_10014", // Epic Link (classic)
].join(",");

type JiraEnrichment = Partial<Omit<JiraLink, "id" | "company_id" | "jira_key" | "added_by" | "added_at">>;

async function fetchJiraIssue(key: string): Promise<JiraEnrichment | null> {
  const email = process.env.ATLASSIAN_EMAIL;
  const token = process.env.ATLASSIAN_API_TOKEN;
  if (!email || !token) return null;
  try {
    const auth = Buffer.from(`${email}:${token}`).toString("base64");
    const res = await fetch(
      `${JIRA_BASE}/rest/api/3/issue/${key}?fields=${FIELDS}`,
      { headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) return null;
    const d = await res.json();
    const f = d.fields ?? {};

    // Sprint: customfield_10020 is an array; pick the active or most recent sprint
    let sprint: string | null = null;
    let sprintState: string | null = null;
    let sprintEnd: string | null = null;
    const sprints: { name: string; state: string; endDate?: string }[] = f.customfield_10020 ?? [];
    if (sprints.length) {
      const active = sprints.find((s) => s.state === "active") ?? sprints[sprints.length - 1];
      sprint = active.name;
      sprintState = active.state;
      sprintEnd = active.endDate ? active.endDate.split("T")[0] : null;
    }

    // Story points: try next-gen first, then classic
    const storyPoints: number | null =
      f.customfield_10028 ?? f.customfield_10016 ?? null;

    // Epic: parent (next-gen) or customfield_10014 (classic)
    const epicKey: string | null = f.parent?.key ?? f.customfield_10014 ?? null;
    const epicName: string | null = f.parent?.fields?.summary ?? null;

    return {
      jira_summary: f.summary ?? null,
      jira_status: f.status?.name ?? null,
      jira_assignee: f.assignee?.displayName ?? null,
      jira_priority: f.priority?.name ?? null,
      jira_type: f.issuetype?.name ?? null,
      jira_sprint: sprint,
      jira_sprint_state: sprintState,
      jira_sprint_end: sprintEnd,
      jira_story_points: storyPoints,
      jira_epic_key: epicKey,
      jira_epic_name: epicName,
      jira_due_date: f.duedate ?? null,
      jira_labels: f.labels?.length ? f.labels : null,
      synced_at: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function addJiraLink(_: unknown, fd: FormData) {
  const member = await requireMember();
  const companyId = fd.get("company_id") as string;
  const rawKey = (fd.get("jira_key") as string ?? "").trim().toUpperCase();

  if (!JIRA_KEY_RE.test(rawKey)) return { error: "Enter a valid Jira key like KAN-57." };

  const enriched = await fetchJiraIssue(rawKey);

  const supabase = await createClient();
  const { error } = await supabase.from("brand_jira_links").upsert(
    { company_id: companyId, jira_key: rawKey, added_by: member.id, ...(enriched ?? {}) },
    { onConflict: "company_id,jira_key" },
  );
  if (error) return { error: error.message };

  revalidatePath(`/companies/${companyId}`);
  return { ok: true, key: rawKey };
}

export async function removeJiraLink(id: string, companyId: string) {
  const supabase = await createClient();
  await supabase.from("brand_jira_links").delete().eq("id", id);
  revalidatePath(`/companies/${companyId}`);
}

export async function refreshJiraLinks(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("brand_jira_links")
    .select("id, jira_key")
    .eq("company_id", companyId);
  if (!data?.length) return;

  for (const link of data) {
    const enriched = await fetchJiraIssue(link.jira_key);
    if (enriched) {
      await supabase.from("brand_jira_links").update(enriched).eq("id", link.id);
    }
  }
  revalidatePath(`/companies/${companyId}`);
}
