"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { JiraLink } from "@/lib/types";

const JIRA_BASE = "https://insixti.atlassian.net";
const JIRA_KEY_RE = /^[A-Z]+-\d+$/;

async function fetchJiraIssue(key: string): Promise<Partial<JiraLink> | null> {
  const email = process.env.ATLASSIAN_EMAIL;
  const token = process.env.ATLASSIAN_API_TOKEN;
  if (!email || !token) return null;
  try {
    const auth = Buffer.from(`${email}:${token}`).toString("base64");
    const res = await fetch(
      `${JIRA_BASE}/rest/api/3/issue/${key}?fields=summary,status,assignee,priority,issuetype`,
      { headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) return null;
    const d = await res.json();
    return {
      jira_summary: d.fields?.summary ?? null,
      jira_status: d.fields?.status?.name ?? null,
      jira_assignee: d.fields?.assignee?.displayName ?? null,
      jira_priority: d.fields?.priority?.name ?? null,
      jira_type: d.fields?.issuetype?.name ?? null,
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
    {
      company_id: companyId,
      jira_key: rawKey,
      added_by: member.id,
      ...(enriched ?? {}),
    },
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
