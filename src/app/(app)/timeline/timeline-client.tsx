"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { cx } from "@/components/ui";
import type { Activity, BrandSpec, BrandSpecChangelog, Deal, JiraLink } from "@/lib/types";
import { ACTIVITY_TYPES, OUTCOMES, STAGE_LABEL, label } from "@/lib/labels";

// ─── Types ───────────────────────────────────────────────────────────────────

type EventGroup = "sales" | "deal" | "onboarding" | "jira";

interface TEvent {
  id: string;
  ts: string;
  group: EventGroup;
  dotClass: string;
  badgeClass: string;
  title: string;
  detail?: string;
  actor?: string;
}

interface Phase {
  label: string;
  start: string;
  end: string | null;
  colorClass: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(ts: string) {
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtDateTime(ts: string) {
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDuration(start: string, end: string) {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  const days = Math.round(ms / 86400000);
  if (days < 1) return "< 1 day";
  if (days === 1) return "1 day";
  return `${days} days`;
}

function groupByMonth(events: TEvent[]) {
  const groups: { key: string; label: string; events: TEvent[] }[] = [];
  for (const e of events) {
    const d = new Date(e.ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const lbl = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    const last = groups[groups.length - 1];
    if (last?.key === key) {
      last.events.push(e);
    } else {
      groups.push({ key, label: lbl, events: [e] });
    }
  }
  return groups;
}

const JIRA_BASE = "https://insixti.atlassian.net";

function jiraStatusColor(status: string | null): { dot: string; badge: string } {
  if (!status) return { dot: "bg-slate-400", badge: "bg-slate-50 text-slate-500 ring-1 ring-slate-100" };
  const s = status.toLowerCase();
  if (s.includes("progress") || s.includes("active") || s.includes("review"))
    return { dot: "bg-blue-500", badge: "bg-blue-50 text-blue-700 ring-1 ring-blue-100" };
  if (s.includes("done") || s.includes("closed") || s.includes("resolved") || s.includes("live"))
    return { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100" };
  if (s.includes("block") || s.includes("urgent"))
    return { dot: "bg-red-500", badge: "bg-red-50 text-red-700 ring-1 ring-red-100" };
  return { dot: "bg-slate-400", badge: "bg-slate-50 text-slate-500 ring-1 ring-slate-100" };
}

function mergeEvents(
  activities: Activity[],
  deals: Deal[],
  spec: BrandSpec | null,
  changelog: BrandSpecChangelog[],
  jiraLinks: JiraLink[],
  memberNames: Record<string, string>,
): TEvent[] {
  const events: TEvent[] = [];

  for (const a of activities) {
    const outcomeStr = a.outcome ? label(OUTCOMES, a.outcome) : null;
    const parts = [outcomeStr, a.notes?.slice(0, 120)].filter(Boolean);
    events.push({
      id: a.id,
      ts: a.occurred_at,
      group: "sales",
      dotClass: "bg-blue-500",
      badgeClass: "bg-blue-50 text-blue-700 ring-1 ring-blue-100",
      title: label(ACTIVITY_TYPES, a.type),
      detail: parts.length ? parts.join(" · ") : undefined,
      actor: a.rep_id ? memberNames[a.rep_id] : (a.rep_name ?? undefined),
    });
  }

  for (const d of deals) {
    events.push({
      id: `deal-open-${d.id}`,
      ts: d.created_at,
      group: "deal",
      dotClass: "bg-violet-500",
      badgeClass: "bg-violet-50 text-violet-700 ring-1 ring-violet-100",
      title: "Deal opened",
      detail: `Stage: ${STAGE_LABEL[d.stage]}`,
      actor: memberNames[d.owner_id],
    });
    if (d.closed_at && (d.stage === "won" || d.stage === "lost")) {
      events.push({
        id: `deal-close-${d.id}`,
        ts: d.closed_at,
        group: "deal",
        dotClass: d.stage === "won" ? "bg-emerald-500" : "bg-red-500",
        badgeClass:
          d.stage === "won"
            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"
            : "bg-red-50 text-red-700 ring-1 ring-red-100",
        title: d.stage === "won" ? "Deal won" : "Deal lost",
        actor: memberNames[d.owner_id],
      });
    }
  }

  if (spec) {
    events.push({
      id: `spec-${spec.id}`,
      ts: spec.created_at,
      group: "onboarding",
      dotClass: "bg-amber-500",
      badgeClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
      title: "Onboarding doc started",
      actor: spec.created_by ? memberNames[spec.created_by] : undefined,
    });

    for (const c of changelog) {
      const isStatus = c.field_label === "Status";
      const isChecklist = c.field_label.includes("checklist");
      events.push({
        id: c.id,
        ts: c.changed_at,
        group: "onboarding",
        dotClass: isStatus ? "bg-emerald-500" : isChecklist ? "bg-teal-500" : "bg-slate-400",
        badgeClass: isStatus
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"
          : isChecklist
          ? "bg-teal-50 text-teal-700 ring-1 ring-teal-100"
          : "bg-slate-50 text-slate-600 ring-1 ring-slate-100",
        title: isStatus ? `Status → ${c.new_value ?? ""}` : c.field_label,
        detail:
          !isStatus && c.old_value && c.new_value
            ? `${c.old_value} → ${c.new_value}`
            : !isStatus && !c.old_value && c.new_value
            ? c.new_value
            : undefined,
        actor: c.changed_by ? memberNames[c.changed_by] : undefined,
      });
    }
  }

  for (const j of jiraLinks) {
    const colors = jiraStatusColor(j.jira_status);
    events.push({
      id: `jira-${j.id}`,
      ts: j.added_at,
      group: "jira",
      dotClass: colors.dot,
      badgeClass: colors.badge,
      title: j.jira_key,
      detail: j.jira_summary ?? undefined,
      actor: j.jira_assignee ?? undefined,
    });
  }

  return events.sort((a, b) => a.ts.localeCompare(b.ts));
}

function computePhases(
  activities: Activity[],
  deals: Deal[],
  spec: BrandSpec | null,
  changelog: BrandSpecChangelog[],
): Phase[] {
  const phases: Phase[] = [];

  const statusAt: Record<string, string> = {};
  for (const c of changelog) {
    if (c.field_label === "Status" && c.new_value) {
      statusAt[c.new_value] = c.changed_at;
    }
  }

  const salesChecks = changelog.filter((c) => c.field_label === "Sales checklist" && c.new_value);
  const techChecks = changelog.filter((c) => c.field_label === "Tech checklist" && c.new_value);
  const wonDeal = deals.find((d) => d.stage === "won");
  const lostDeal = deals.find((d) => d.stage === "lost");

  if (activities.length) {
    phases.push({
      label: "Sales Phase",
      start: activities[0].occurred_at,
      end: wonDeal?.closed_at ?? lostDeal?.closed_at ?? null,
      colorClass: "bg-blue-500",
    });
  }

  if (spec) {
    phases.push({
      label: "Onboarding Prep",
      start: spec.created_at,
      end: statusAt["sales_ready"] ?? null,
      colorClass: "bg-amber-400",
    });

    if (statusAt["tech_active"] || statusAt["sales_ready"]) {
      phases.push({
        label: "Tech Onboarding",
        start: statusAt["tech_active"] ?? statusAt["sales_ready"],
        end: statusAt["live"] ?? null,
        colorClass: "bg-emerald-500",
      });
    }

    if (salesChecks.length >= 2) {
      phases.push({
        label: "Sales Checklist",
        start: salesChecks[0].changed_at,
        end: salesChecks[salesChecks.length - 1].changed_at,
        colorClass: "bg-orange-400",
      });
    }

    if (techChecks.length >= 2) {
      phases.push({
        label: "Tech Checklist",
        start: techChecks[0].changed_at,
        end: techChecks[techChecks.length - 1].changed_at,
        colorClass: "bg-teal-500",
      });
    }
  }

  return phases;
}

// ─── Gantt ───────────────────────────────────────────────────────────────────

function GanttView({ phases }: { phases: Phase[] }) {
  if (!phases.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center">
        <p className="text-sm text-slate-400">
          No phase data yet — phases appear as you fill in the onboarding doc and checklist.
        </p>
      </div>
    );
  }

  const now = new Date().toISOString();
  const minTs = Math.min(...phases.map((p) => new Date(p.start).getTime()));
  const maxTs = Math.max(...phases.map((p) => new Date(p.end ?? now).getTime()));
  const totalMs = maxTs - minTs || 1;

  return (
    <div className="space-y-6">
      {/* Chart */}
      <div>
        <div className="mb-2 flex justify-between pl-36 text-xs text-slate-400">
          <span>{fmtDate(new Date(minTs).toISOString())}</span>
          <span>{fmtDate(new Date(maxTs).toISOString())}</span>
        </div>
        <div className="space-y-2.5">
          {phases.map((p) => {
            const start = new Date(p.start).getTime();
            const end = new Date(p.end ?? now).getTime();
            const left = ((start - minTs) / totalMs) * 100;
            const width = Math.max(((end - start) / totalMs) * 100, 1);
            const ongoing = !p.end;
            const dur = fmtDuration(p.start, p.end ?? now);

            return (
              <div key={p.label} className="flex items-center gap-3">
                <div className="w-32 shrink-0 text-right text-xs font-medium text-slate-500">
                  {p.label}
                </div>
                <div className="relative h-7 flex-1 overflow-hidden rounded-md bg-slate-100">
                  <div
                    title={`${fmtDate(p.start)} → ${p.end ? fmtDate(p.end) : "ongoing"} (${dur})`}
                    className={cx(
                      "absolute flex h-full items-center rounded-md px-2.5 text-xs font-semibold text-white shadow-sm",
                      p.colorClass,
                      ongoing ? "opacity-75" : "",
                    )}
                    style={{ left: `${left}%`, width: `${width}%` }}
                  >
                    <span className="truncate">
                      {dur}
                      {ongoing ? " · ongoing" : ""}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Milestone table */}
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
          Phase milestones
        </p>
        <div className="overflow-hidden rounded-xl border border-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500">Phase</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500">Started</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500">Completed</th>
                <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {phases.map((p) => (
                <tr key={p.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={cx("h-2 w-2 shrink-0 rounded-full", p.colorClass)} />
                      <span className="font-medium text-slate-700">{p.label}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{fmtDate(p.start)}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {p.end ? (
                      fmtDate(p.end)
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-600">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                        Ongoing
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-600">
                    {fmtDuration(p.start, p.end ?? new Date().toISOString())}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Work Items panel ─────────────────────────────────────────────────────────

function WorkItemsPanel({
  allJiraLinks,
  companyNameMap,
}: {
  allJiraLinks: JiraLink[];
  companyNameMap: Record<string, string>;
}) {
  const open = allJiraLinks.filter((j) => {
    const s = (j.jira_status ?? "").toLowerCase();
    return !s.includes("done") && !s.includes("closed") && !s.includes("resolved") && !s.includes("live");
  });

  // Group by company
  const byCompany: Record<string, JiraLink[]> = {};
  for (const j of open) {
    if (!byCompany[j.company_id]) byCompany[j.company_id] = [];
    byCompany[j.company_id].push(j);
  }

  if (!open.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
        <p className="text-sm text-slate-400">No open Jira work items linked to any brand.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {Object.entries(byCompany).map(([companyId, links]) => (
        <div key={companyId} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="mb-3 text-sm font-semibold text-slate-700">
            {companyNameMap[companyId] ?? "Unknown brand"}
          </p>
          <ul className="space-y-2">
            {links.map((j) => {
              const colors = jiraStatusColor(j.jira_status);
              return (
                <li key={j.id} className="flex items-start gap-3">
                  <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", colors.dot)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`${JIRA_BASE}/browse/${j.jira_key}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-sm font-semibold text-blue-700 hover:underline"
                      >
                        {j.jira_key}
                        <svg className="ml-1 inline h-3 w-3 opacity-50" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7M7 1h4m0 0v4m0-4L5 7" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </a>
                      {j.jira_status && (
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", colors.badge)}>
                          {j.jira_status}
                        </span>
                      )}
                      {j.jira_type && (
                        <span className="rounded px-1.5 py-0.5 text-xs text-slate-400 ring-1 ring-slate-200">
                          {j.jira_type}
                        </span>
                      )}
                    </div>
                    {j.jira_summary && (
                      <p className="mt-0.5 text-sm text-slate-600">{j.jira_summary}</p>
                    )}
                    {j.jira_assignee && (
                      <p className="mt-0.5 text-xs text-slate-400">→ {j.jira_assignee}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props {
  companies: { id: string; name: string }[];
  selectedId: string | null;
  spec: BrandSpec | null;
  changelog: BrandSpecChangelog[];
  activities: Activity[];
  deals: Deal[];
  jiraLinks: JiraLink[];
  allJiraLinks: JiraLink[];
  companyNameMap: Record<string, string>;
  memberNames: Record<string, string>;
}

const GROUP_META: { key: EventGroup; label: string; dot: string }[] = [
  { key: "sales", label: "Sales activity", dot: "bg-blue-500" },
  { key: "deal", label: "Deal events", dot: "bg-violet-500" },
  { key: "onboarding", label: "Onboarding", dot: "bg-amber-500" },
  { key: "jira", label: "Jira issues", dot: "bg-indigo-500" },
];

export function TimelineClient({
  companies,
  selectedId,
  spec,
  changelog,
  activities,
  deals,
  jiraLinks,
  allJiraLinks,
  companyNameMap,
  memberNames,
}: Props) {
  const router = useRouter();
  const [view, setView] = useState<"timeline" | "gantt" | "workitems">("timeline");
  const [filter, setFilter] = useState<Set<EventGroup>>(new Set(["sales", "deal", "onboarding", "jira"]));
  const [asc, setAsc] = useState(false);

  const allEvents = useMemo(
    () => mergeEvents(activities, deals, spec, changelog, jiraLinks, memberNames),
    [activities, deals, spec, changelog, jiraLinks, memberNames],
  );

  const shownEvents = useMemo(() => {
    const f = allEvents.filter((e) => filter.has(e.group));
    return asc ? f : [...f].reverse();
  }, [allEvents, filter, asc]);

  const monthGroups = useMemo(() => groupByMonth(shownEvents), [shownEvents]);

  const phases = useMemo(
    () => computePhases(activities, deals, spec, changelog),
    [activities, deals, spec, changelog],
  );

  const toggleFilter = (g: EventGroup) =>
    setFilter((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });

  const totalEvents = activities.length + deals.length + changelog.length + jiraLinks.length + (spec ? 1 : 0);
  const openJiraCount = allJiraLinks.filter((j) => {
    const s = (j.jira_status ?? "").toLowerCase();
    return !s.includes("done") && !s.includes("closed") && !s.includes("resolved") && !s.includes("live");
  }).length;

  return (
    <div className="space-y-5">
      {/* Top bar: brand picker + Work Items toggle */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Work Items button — global across all brands */}
        <button
          onClick={() => setView(view === "workitems" ? "timeline" : "workitems")}
          className={cx(
            "flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium shadow-sm transition-colors",
            view === "workitems"
              ? "border-indigo-300 bg-indigo-600 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
          )}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
          </svg>
          Work Items
          {openJiraCount > 0 && (
            <span className={cx(
              "ml-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold",
              view === "workitems" ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-700",
            )}>
              {openJiraCount}
            </span>
          )}
        </button>

        <span className="text-slate-300">|</span>
        <label className="text-sm font-medium text-slate-600">Brand</label>
        <select
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          value={selectedId ?? ""}
          onChange={(e) => {
            const id = e.target.value;
            router.push(id ? `/timeline?company_id=${id}` : "/timeline");
          }}
        >
          <option value="">— Select a brand —</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Work Items panel — shown regardless of selected brand */}
      {view === "workitems" && (
        <div>
          <p className="mb-3 text-sm font-medium text-slate-500">
            Open Jira work items across all brands ({openJiraCount})
          </p>
          <WorkItemsPanel allJiraLinks={allJiraLinks} companyNameMap={companyNameMap} />
        </div>
      )}

      {view !== "workitems" && !selectedId ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-20 text-center">
          <svg
            className="mx-auto mb-3 h-10 w-10 text-slate-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M22 12h-4l-3 9L9 3l-3 9H2" />
          </svg>
          <p className="text-sm font-medium text-slate-400">Select a brand to view its timeline</p>
        </div>
      ) : view !== "workitems" && (
        <>
          {/* Stats strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Total events", value: totalEvents, color: "text-slate-800" },
              { label: "Sales activities", value: activities.length, color: "text-blue-700" },
              { label: "Jira issues", value: jiraLinks.length, color: "text-indigo-700" },
              {
                label: "Checklist items done",
                value:
                  (spec?.sales_checklist_done.length ?? 0) +
                  (spec?.tech_checklist_done.length ?? 0),
                color: "text-emerald-700",
              },
            ].map(({ label: lbl, value, color }) => (
              <div
                key={lbl}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
              >
                <div className={cx("text-2xl font-bold tabular-nums", color)}>{value}</div>
                <div className="mt-0.5 text-xs text-slate-400">{lbl}</div>
              </div>
            ))}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-3">
            {/* View toggle */}
            <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white text-sm shadow-sm">
              {(["timeline", "gantt"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={cx(
                    "px-4 py-2 font-medium transition-colors",
                    view === v
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {v === "timeline" ? "Timeline" : "Comparison"}
                </button>
              ))}
            </div>

            {view === "timeline" && (
              <>
                {/* Group filters */}
                <div className="flex flex-wrap gap-1.5">
                  {GROUP_META.map(({ key, label: lbl, dot }) => (
                    <button
                      key={key}
                      onClick={() => toggleFilter(key)}
                      className={cx(
                        "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                        filter.has(key)
                          ? "border-slate-200 bg-slate-100 text-slate-700"
                          : "border-slate-200 text-slate-300",
                      )}
                    >
                      <span className={cx("h-1.5 w-1.5 rounded-full", filter.has(key) ? dot : "bg-slate-300")} />
                      {lbl}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setAsc((v) => !v)}
                  className="ml-auto flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700"
                >
                  <span>{asc ? "↑" : "↓"}</span>
                  <span>{asc ? "Oldest first" : "Newest first"}</span>
                </button>
              </>
            )}
          </div>

          {/* Timeline view */}
          {view === "timeline" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              {shownEvents.length === 0 ? (
                <p className="text-sm text-slate-400">No events match the selected filters.</p>
              ) : (
                <div className="space-y-8">
                  {monthGroups.map((group) => (
                    <div key={group.key}>
                      <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-400">
                        <span className="flex-1 border-t border-slate-100" />
                        {group.label}
                        <span className="flex-1 border-t border-slate-100" />
                      </p>
                      <ol className="relative ml-2 space-y-5 border-l-2 border-slate-100 pl-6">
                        {group.events.map((e) => (
                          <li key={e.id} className="relative">
                            <span
                              className={cx(
                                "absolute -left-[1.65rem] top-1 h-3 w-3 rounded-full border-2 border-white shadow-sm",
                                e.dotClass,
                              )}
                            />
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              {e.group === "jira" ? (
                                <a
                                  href={`${JIRA_BASE}/browse/${e.title}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={cx(
                                    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-semibold hover:opacity-80",
                                    e.badgeClass,
                                  )}
                                >
                                  {e.title}
                                  <svg className="h-2.5 w-2.5 opacity-60" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                                    <path d="M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7M7 1h4m0 0v4m0-4L5 7" strokeLinecap="round" strokeLinejoin="round"/>
                                  </svg>
                                </a>
                              ) : (
                                <span
                                  className={cx(
                                    "inline-block rounded-md px-2 py-0.5 text-xs font-semibold",
                                    e.badgeClass,
                                  )}
                                >
                                  {e.title}
                                </span>
                              )}
                              <time className="text-xs text-slate-400">{fmtDateTime(e.ts)}</time>
                              {e.actor && (
                                <span className="text-xs text-slate-400">· {e.actor}</span>
                              )}
                            </div>
                            {e.detail && (
                              <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-500">
                                {e.detail}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Gantt / Comparison view */}
          {view === "gantt" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="mb-5 text-sm font-semibold text-slate-700">Phase Comparison</p>
              <GanttView phases={phases} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
