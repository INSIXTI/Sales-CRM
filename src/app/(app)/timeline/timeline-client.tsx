"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { cx } from "@/components/ui";
import type { Activity, BrandSpec, BrandSpecChangelog, Deal } from "@/lib/types";
import { ACTIVITY_TYPES, OUTCOMES, STAGE_LABEL, label } from "@/lib/labels";

// ─── Types ───────────────────────────────────────────────────────────────────

type EventGroup = "sales" | "deal" | "onboarding";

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

function mergeEvents(
  activities: Activity[],
  deals: Deal[],
  spec: BrandSpec | null,
  changelog: BrandSpecChangelog[],
  memberNames: Record<string, string>,
): TEvent[] {
  const events: TEvent[] = [];

  for (const a of activities) {
    const outcomeStr = a.outcome ? label(OUTCOMES, a.outcome) : null;
    const parts = [outcomeStr, a.notes?.slice(0, 100)].filter(Boolean);
    events.push({
      id: a.id,
      ts: a.occurred_at,
      group: "sales",
      dotClass: "bg-blue-400",
      badgeClass: "bg-blue-50 text-blue-700",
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
      dotClass: "bg-purple-400",
      badgeClass: "bg-purple-50 text-purple-700",
      title: "Deal opened",
      detail: `Stage: ${STAGE_LABEL[d.stage]}`,
      actor: memberNames[d.owner_id],
    });
    if (d.closed_at && (d.stage === "won" || d.stage === "lost")) {
      events.push({
        id: `deal-close-${d.id}`,
        ts: d.closed_at,
        group: "deal",
        dotClass: d.stage === "won" ? "bg-green-500" : "bg-red-400",
        badgeClass: d.stage === "won" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700",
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
      dotClass: "bg-amber-400",
      badgeClass: "bg-amber-50 text-amber-700",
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
        dotClass: isStatus ? "bg-emerald-500" : isChecklist ? "bg-teal-400" : "bg-slate-300",
        badgeClass: isStatus
          ? "bg-emerald-50 text-emerald-700"
          : isChecklist
          ? "bg-teal-50 text-teal-700"
          : "bg-slate-50 text-slate-600",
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
      colorClass: "bg-blue-400",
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
      <p className="text-sm text-slate-400">
        Not enough data yet — phases appear as you fill in the onboarding doc and checklist.
      </p>
    );
  }

  const now = new Date().toISOString();
  const minTs = Math.min(...phases.map((p) => new Date(p.start).getTime()));
  const maxTs = Math.max(...phases.map((p) => new Date(p.end ?? now).getTime()));
  const totalMs = maxTs - minTs || 1;

  return (
    <div>
      <div className="mb-1 flex justify-between pl-36 text-xs text-slate-400">
        <span>{fmtDate(new Date(minTs).toISOString())}</span>
        <span>{fmtDate(new Date(maxTs).toISOString())}</span>
      </div>
      <div className="space-y-3">
        {phases.map((p) => {
          const start = new Date(p.start).getTime();
          const end = new Date(p.end ?? now).getTime();
          const left = ((start - minTs) / totalMs) * 100;
          const width = Math.max(((end - start) / totalMs) * 100, 0.5);
          const ongoing = !p.end;
          const dur = fmtDuration(p.start, p.end ?? now);

          return (
            <div key={p.label} className="flex items-center gap-3">
              <div className="w-32 shrink-0 text-right text-xs font-medium text-slate-600">
                {p.label}
              </div>
              <div className="relative h-8 flex-1 rounded bg-slate-100">
                <div
                  title={`${fmtDate(p.start)} → ${p.end ? fmtDate(p.end) : "ongoing"} (${dur})`}
                  className={cx(
                    "absolute flex h-full items-center rounded px-2 text-xs font-medium text-white",
                    p.colorClass,
                    ongoing ? "opacity-80" : "",
                  )}
                  style={{ left: `${left}%`, width: `${width}%` }}
                >
                  <span className="truncate">{dur}{ongoing ? " ·ongoing" : ""}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Milestone table */}
      <div className="mt-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Milestones</p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              <th className="py-2 text-left text-xs font-medium text-slate-500">Phase</th>
              <th className="py-2 text-left text-xs font-medium text-slate-500">Started</th>
              <th className="py-2 text-left text-xs font-medium text-slate-500">Completed</th>
              <th className="py-2 text-right text-xs font-medium text-slate-500">Duration</th>
            </tr>
          </thead>
          <tbody>
            {phases.map((p) => (
              <tr key={p.label} className="border-b border-slate-50">
                <td className="py-2 font-medium text-slate-700">
                  <span className={cx("mr-2 inline-block h-2 w-2 rounded-full", p.colorClass)} />
                  {p.label}
                </td>
                <td className="py-2 text-slate-600">{fmtDate(p.start)}</td>
                <td className="py-2 text-slate-600">
                  {p.end ? fmtDate(p.end) : <span className="text-amber-600">Ongoing</span>}
                </td>
                <td className="py-2 text-right text-slate-600">
                  {fmtDuration(p.start, p.end ?? new Date().toISOString())}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
  memberNames: Record<string, string>;
}

const GROUP_META: { key: EventGroup; label: string; dot: string }[] = [
  { key: "sales", label: "Sales activity", dot: "bg-blue-400" },
  { key: "deal", label: "Deal events", dot: "bg-purple-400" },
  { key: "onboarding", label: "Onboarding", dot: "bg-amber-400" },
];

export function TimelineClient({
  companies,
  selectedId,
  spec,
  changelog,
  activities,
  deals,
  memberNames,
}: Props) {
  const router = useRouter();
  const [view, setView] = useState<"timeline" | "gantt">("timeline");
  const [filter, setFilter] = useState<Set<EventGroup>>(new Set(["sales", "deal", "onboarding"]));
  const [asc, setAsc] = useState(true);

  const allEvents = useMemo(
    () => mergeEvents(activities, deals, spec, changelog, memberNames),
    [activities, deals, spec, changelog, memberNames],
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

  return (
    <div className="space-y-4">
      {/* Brand picker */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-medium text-slate-700">Brand</label>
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

      {!selectedId ? (
        <div className="rounded-lg border border-slate-200 bg-white p-16 text-center text-slate-400">
          Select a brand to view its timeline.
        </div>
      ) : (
        <>
          {/* Stats row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Activities", value: activities.length },
              { label: "Deals", value: deals.length },
              { label: "Spec changes", value: changelog.length },
              {
                label: "Checklist done",
                value: (spec?.sales_checklist_done.length ?? 0) + (spec?.tech_checklist_done.length ?? 0),
              },
            ].map(({ label: lbl, value }) => (
              <div key={lbl} className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-2xl font-bold text-slate-800">{value}</div>
                <div className="mt-0.5 text-xs text-slate-500">{lbl}</div>
              </div>
            ))}
          </div>

          {/* View toggle */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex overflow-hidden rounded-lg border border-slate-200 text-sm">
              {(["timeline", "gantt"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={cx(
                    "px-4 py-2 font-medium transition",
                    view === v
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {v === "timeline" ? "Timeline" : "Comparison"}
                </button>
              ))}
            </div>

            {view === "timeline" && (
              <>
                <div className="flex flex-wrap gap-2">
                  {GROUP_META.map(({ key, label: lbl, dot }) => (
                    <button
                      key={key}
                      onClick={() => toggleFilter(key)}
                      className={cx(
                        "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition",
                        filter.has(key)
                          ? "border-transparent bg-slate-100 text-slate-700"
                          : "border-slate-200 text-slate-400 line-through",
                      )}
                    >
                      <span className={cx("h-2 w-2 rounded-full", dot)} />
                      {lbl}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setAsc((v) => !v)}
                  className="ml-auto text-xs text-slate-500 hover:text-slate-800"
                >
                  {asc ? "↑ Oldest first" : "↓ Newest first"}
                </button>
              </>
            )}
          </div>

          {/* Timeline view */}
          {view === "timeline" && (
            <div className="rounded-lg border border-slate-200 bg-white p-6">
              {shownEvents.length === 0 ? (
                <p className="text-sm text-slate-400">No events match the selected filters.</p>
              ) : (
                monthGroups.map((group) => (
                  <div key={group.key} className="mb-8 last:mb-0">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {group.label}
                    </p>
                    <ol className="relative ml-3 space-y-5 border-l border-slate-200">
                      {group.events.map((e) => (
                        <li key={e.id} className="ml-5">
                          <span
                            className={cx(
                              "absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white",
                              e.dotClass,
                            )}
                          />
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span
                              className={cx(
                                "inline-block rounded px-1.5 py-0.5 text-xs font-medium",
                                e.badgeClass,
                              )}
                            >
                              {e.title}
                            </span>
                            <time className="text-xs text-slate-400">{fmtDateTime(e.ts)}</time>
                            {e.actor && (
                              <span className="text-xs text-slate-500">· {e.actor}</span>
                            )}
                          </div>
                          {e.detail && (
                            <p className="mt-0.5 max-w-lg text-xs text-slate-500">{e.detail}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Gantt / Comparison view */}
          {view === "gantt" && (
            <div className="rounded-lg border border-slate-200 bg-white p-6">
              <p className="mb-5 text-sm font-semibold text-slate-700">Phase Comparison</p>
              <GanttView phases={phases} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
