"use client";

import { useActionState, useOptimistic, useRef, useTransition } from "react";
import { Badge, Button, Card, Field, Input, Select, Textarea, cx } from "@/components/ui";
import type { BrandSpec, BrandSpecChangelog, JiraLink, TeamMember } from "@/lib/types";
import {
  savePartA, savePartB, savePartC, savePartD, savePartE,
  saveMeta, toggleChecklistItem,
} from "./onboarding-actions";
import { addJiraLink, removeJiraLink, refreshJiraLinks } from "./jira-actions";

// ─── Constants ──────────────────────────────────────────────────────────────

const STATUS_STEPS: { key: string; label: string }[] = [
  { key: "draft",        label: "Draft" },
  { key: "sales_ready",  label: "Sales Ready" },
  { key: "tech_active",  label: "Tech Active" },
  { key: "live",         label: "Live" },
];

const SALES_CHECKLIST = [
  { key: "s1", label: "Brand agreed to onboard; date recorded in Part A" },
  { key: "s2", label: "Part A complete — store domain and regions filled" },
  { key: "s3", label: "Verticals marked in Part B; tech contact named for each" },
  { key: "s4", label: "Every agreed charge recorded in Part C, matches the agreement" },
  { key: "s5", label: "D1–D5 in Part D answered, no row left blank" },
  { key: "s6", label: "If theme changes allowed, brand knows Tech will request collaborator access" },
  { key: "s7", label: "Brand knows Insixti will create an app in its store" },
  { key: "s8", label: "Part E complete — stock plan and payment model recorded" },
  { key: "s9", label: "Every Open item has an owner and a date" },
  { key: "s10", label: "Completed document sent to the tech point of contact" },
];

const TECH_CHECKLIST = [
  { key: "t1",  label: "Every Sales checklist item ticked; Parts A–E filled" },
  { key: "t2",  label: "Open items understood; none blocks the steps below" },
  { key: "t3",  label: "Insixti app created in the brand's store" },
  { key: "t4",  label: "Client ID, client secret and store domain collected (not in chat)" },
  { key: "t5",  label: "Store connected to Insixti OMS/ERP" },
  { key: "t6",  label: "Brand's order data visible in the order system" },
  { key: "t7",  label: "Storefront components in place per D1" },
  { key: "t8",  label: "Checkout handled per D2" },
  { key: "t9",  label: "Fulfillment values, shipping and delivery options added per D3" },
  { key: "t10", label: "Collaborator access requested and received (only if D4 = Yes)" },
  { key: "t11", label: "Changes made as a draft; nothing published yet (only if D4 = Yes)" },
  { key: "t12", label: "Brand reviewed and approved draft per D5 (only if D4 = Yes)" },
  { key: "t13", label: "60-min: brand knows warehouses; Operations received stock" },
  { key: "t14", label: "3-hour/same-day: Operations confirmed brand's warehouse is ready" },
  { key: "t15", label: "Every agreed item ticked; brand has given go-ahead" },
  { key: "t16", label: "Tech told Operations that technical go-live is complete" },
];

const YES_NO = [
  { value: "true",  label: "Yes" },
  { value: "false", label: "No" },
];
const CREATOR_OPTIONS = [
  { value: "brand",   label: "Brand" },
  { value: "insixti", label: "Insixti" },
];
const VALUES_BY_OPTIONS = [
  { value: "insixti", label: "Insixti" },
  { value: "brand",   label: "Brand's own operations team" },
];

// ─── Helpers ────────────────────────────────────────────────────────────────

function bool(v: boolean | null | undefined): string {
  if (v === true)  return "Yes";
  if (v === false) return "No";
  return "—";
}
function val(v: string | null | undefined) { return v ?? "—"; }

function fmt(ts: string) {
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// ─── Status bar ─────────────────────────────────────────────────────────────

function StatusPipeline({ status }: { status: string }) {
  const idx = STATUS_STEPS.findIndex((s) => s.key === status);
  return (
    <ol className="flex gap-0">
      {STATUS_STEPS.map((s, i) => {
        const done    = i < idx;
        const current = i === idx;
        return (
          <li
            key={s.key}
            className={cx(
              "flex-1 py-2 px-3 text-center text-xs font-medium border-y border-r first:border-l first:rounded-l-lg last:rounded-r-lg",
              done    ? "bg-emerald-700 text-white border-emerald-700"
              : current ? "bg-emerald-50 text-emerald-800 border-emerald-300"
              : "bg-white text-slate-400 border-slate-200",
            )}
          >
            {done && "✓ "}{s.label}
          </li>
        );
      })}
    </ol>
  );
}

// ─── Meta card (status + jira + notes) ──────────────────────────────────────

function MetaCard({ spec }: { spec: BrandSpec }) {
  const [state, action, pending] = useActionState(saveMeta, null);
  const jiraUrl = process.env.NEXT_PUBLIC_JIRA_URL ?? "https://insixti.atlassian.net";
  return (
    <Card>
      <StatusPipeline status={spec.status} />
      <details className="mt-4 group">
        <summary className="cursor-pointer text-sm font-medium text-emerald-700 select-none">Edit status &amp; Jira</summary>
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="spec_id" value={spec.id} />
          <Field label="Status">
            <Select name="status" defaultValue={spec.status} options={STATUS_STEPS.map((s) => ({ value: s.key, label: s.label }))} />
          </Field>
          <Field label="Jira ticket key" hint="e.g. INS-42">
            <Input name="jira_ticket" defaultValue={spec.jira_ticket ?? ""} placeholder="INS-42" />
          </Field>
          <Field label="Notes">
            <Textarea name="notes" defaultValue={spec.notes ?? ""} rows={3} />
          </Field>
          <Button type="submit" disabled={pending}>Save</Button>
          {state != null && "error" in state && (
            <p className="text-sm text-red-600">{(state as { error: string }).error}</p>
          )}
        </form>
      </details>
      {spec.jira_ticket && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className="text-slate-500">Jira:</span>
          <a
            href={`${jiraUrl}/browse/${spec.jira_ticket}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 font-mono text-blue-700 hover:bg-blue-100"
          >
            {spec.jira_ticket}
            <svg className="h-3 w-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7M7 1h4m0 0v4m0-4L5 7" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </a>
        </div>
      )}
      {spec.notes && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{spec.notes}</p>}
    </Card>
  );
}

// ─── Part A ──────────────────────────────────────────────────────────────────

function PartACard({ spec, team }: { spec: BrandSpec; team: TeamMember[] }) {
  const [, action, pending] = useActionState(savePartA, null);
  const teamOptions = team.map((m) => ({ value: m.id, label: m.full_name }));
  return (
    <Card title="Part A — Brand &amp; Contacts">
      <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <Def term="Sales owner">{val(team.find((m) => m.id === spec.sales_owner_id)?.full_name)}</Def>
        <Def term="Agreed date">{val(spec.agreed_date)}</Def>
        <Def term="Myshopify domain">{val(spec.myshopify_domain)}</Def>
        <Def term="Regions">{val(spec.regions)}</Def>
        <Def term="Brand approval contact" className="col-span-2">{val(spec.brand_approval_contact)}</Def>
      </dl>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-emerald-700 select-none">Edit Part A</summary>
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="spec_id" value={spec.id} />
          <Field label="Sales owner">
            <Select name="sales_owner_id" defaultValue={spec.sales_owner_id ?? ""} options={teamOptions} placeholder="— select —" />
          </Field>
          <Field label="Date brand agreed to onboard">
            <Input type="date" name="agreed_date" defaultValue={spec.agreed_date ?? ""} />
          </Field>
          <Field label="Myshopify domain" hint="e.g. brand-name.myshopify.com">
            <Input name="myshopify_domain" defaultValue={spec.myshopify_domain ?? ""} />
          </Field>
          <Field label="Regions">
            <Input name="regions" defaultValue={spec.regions ?? ""} placeholder="Mumbai, Delhi…" />
          </Field>
          <Field label="Brand-side approval contact" hint="Name, phone, email">
            <Input name="brand_approval_contact" defaultValue={spec.brand_approval_contact ?? ""} />
          </Field>
          <Button type="submit" disabled={pending}>Save Part A</Button>
        </form>
      </details>
    </Card>
  );
}

// ─── Part B ──────────────────────────────────────────────────────────────────

function PartBCard({ spec }: { spec: BrandSpec }) {
  const [, action, pending] = useActionState(savePartB, null);
  return (
    <Card title="Part B — Delivery Verticals">
      <table className="mb-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="pb-1 font-medium">Vertical</th>
            <th className="pb-1 font-medium">Agreed</th>
            <th className="pb-1 font-medium">Tech contact</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {[
            { label: "60-minute", agreed: spec.vertical_60min, tech: spec.vertical_60min_tech },
            { label: "3-hour (3R)", agreed: spec.vertical_3hour, tech: spec.vertical_3hour_tech },
            { label: "Same-day", agreed: spec.vertical_sameday, tech: spec.vertical_sameday_tech },
          ].map((row) => (
            <tr key={row.label}>
              <td className="py-1 pr-3 font-medium text-slate-700">{row.label}</td>
              <td className="py-1 pr-3">
                <Badge className={row.agreed ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}>
                  {row.agreed ? "Yes" : "No"}
                </Badge>
              </td>
              <td className="py-1 text-slate-600">{val(row.tech)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-emerald-700 select-none">Edit Part B</summary>
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="spec_id" value={spec.id} />
          {[
            { label: "60-minute", key: "60min" },
            { label: "3-hour (3R)", key: "3hour" },
            { label: "Same-day", key: "sameday" },
          ].map(({ label, key }) => (
            <div key={key} className="rounded-lg border border-slate-200 p-3 space-y-2">
              <p className="text-sm font-medium text-slate-700">{label}</p>
              <Field label="Agreed">
                <Select
                  name={`vertical_${key}`}
                  defaultValue={String((spec as unknown as Record<string, unknown>)[`vertical_${key}`] ?? false)}
                  options={YES_NO}
                />
              </Field>
              <Field label="Tech point of contact">
                <Input
                  name={`vertical_${key}_tech`}
                  defaultValue={(spec as unknown as Record<string, string | null>)[`vertical_${key}_tech`] ?? ""}
                  placeholder="Name or role"
                />
              </Field>
            </div>
          ))}
          <Button type="submit" disabled={pending}>Save Part B</Button>
        </form>
      </details>
    </Card>
  );
}

// ─── Part C ──────────────────────────────────────────────────────────────────

function PartCCard({ spec }: { spec: BrandSpec }) {
  const [, action, pending] = useActionState(savePartC, null);
  return (
    <Card title="Part C — Agreed Charges">
      {spec.charges_notes
        ? <p className="mb-3 whitespace-pre-line text-sm text-slate-700">{spec.charges_notes}</p>
        : <p className="mb-3 text-sm text-slate-400">No charges recorded yet.</p>}
      <details>
        <summary className="cursor-pointer text-sm font-medium text-emerald-700 select-none">Edit Part C</summary>
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="spec_id" value={spec.id} />
          <Field label="Agreed charges" hint="Record each charge, the amount, basis, vertical it applies to, and when it is billed.">
            <Textarea name="charges_notes" defaultValue={spec.charges_notes ?? ""} rows={6} />
          </Field>
          <Button type="submit" disabled={pending}>Save Part C</Button>
        </form>
      </details>
    </Card>
  );
}

// ─── Part D ──────────────────────────────────────────────────────────────────

function PartDCard({ spec }: { spec: BrandSpec }) {
  const [, action, pending] = useActionState(savePartD, null);
  return (
    <Card title="Part D — Storefront Decisions">
      <dl className="mb-3 space-y-2 text-sm">
        <Def term="D1 — Who creates storefront components">{val(spec.d1_creator)}</Def>
        <Def term="D2 — Insixti manages checkout">{bool(spec.d2_manages_checkout)}</Def>
        <Def term="D3 — Who adds fulfillment values">{val(spec.d3_values_by)}</Def>
        <Def term="D4 — Allow theme changes">{bool(spec.d4_theme_changes)}</Def>
        <Def term="D5 — Approval contact (if D4 = Yes)">{val(spec.d5_approval)}</Def>
      </dl>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-emerald-700 select-none">Edit Part D</summary>
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="spec_id" value={spec.id} />
          <Field label="D1 — Who creates storefront components">
            <Select name="d1_creator" defaultValue={spec.d1_creator ?? ""} options={CREATOR_OPTIONS} placeholder="— select —" />
          </Field>
          <Field label="D2 — Does Insixti manage the checkout page">
            <Select name="d2_manages_checkout" defaultValue={spec.d2_manages_checkout == null ? "" : String(spec.d2_manages_checkout)} options={YES_NO} placeholder="— select —" />
          </Field>
          <Field label="D3 — Who adds fulfillment values, shipping and delivery options">
            <Select name="d3_values_by" defaultValue={spec.d3_values_by ?? ""} options={VALUES_BY_OPTIONS} placeholder="— select —" />
          </Field>
          <Field label="D4 — Does the brand allow theme changes">
            <Select name="d4_theme_changes" defaultValue={spec.d4_theme_changes == null ? "" : String(spec.d4_theme_changes)} options={YES_NO} placeholder="— select —" />
          </Field>
          <Field label="D5 — Who at brand approves draft changes, and how">
            <Input name="d5_approval" defaultValue={spec.d5_approval ?? ""} placeholder="Name and channel" />
          </Field>
          <Button type="submit" disabled={pending}>Save Part D</Button>
        </form>
      </details>
    </Card>
  );
}

// ─── Part E ──────────────────────────────────────────────────────────────────

function PartECard({ spec }: { spec: BrandSpec }) {
  const [, action, pending] = useActionState(savePartE, null);
  return (
    <Card title="Part E — Inventory &amp; Payment">
      <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <Def term="Warehouse names (60-min)">{val(spec.warehouse_names)}</Def>
        <Def term="Brand pickup address (3h/same-day)">{val(spec.brand_pickup_address)}</Def>
        <Def term="COD — 60-min">{bool(spec.cod_60min)}</Def>
        <Def term="COD — 3-hour">{bool(spec.cod_3hour)}</Def>
        <Def term="COD — same-day">{bool(spec.cod_sameday)}</Def>
      </dl>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-emerald-700 select-none">Edit Part E</summary>
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="spec_id" value={spec.id} />
          <Field label="Warehouse names (60-min only)">
            <Input name="warehouse_names" defaultValue={spec.warehouse_names ?? ""} />
          </Field>
          <Field label="Brand pickup address (3-hour / same-day)">
            <Input name="brand_pickup_address" defaultValue={spec.brand_pickup_address ?? ""} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="COD — 60-min">
              <Select name="cod_60min" defaultValue={spec.cod_60min == null ? "" : String(spec.cod_60min)} options={YES_NO} placeholder="—" />
            </Field>
            <Field label="COD — 3-hour">
              <Select name="cod_3hour" defaultValue={spec.cod_3hour == null ? "" : String(spec.cod_3hour)} options={YES_NO} placeholder="—" />
            </Field>
            <Field label="COD — same-day">
              <Select name="cod_sameday" defaultValue={spec.cod_sameday == null ? "" : String(spec.cod_sameday)} options={YES_NO} placeholder="—" />
            </Field>
          </div>
          <Button type="submit" disabled={pending}>Save Part E</Button>
        </form>
      </details>
    </Card>
  );
}

// ─── Checklist card ──────────────────────────────────────────────────────────

function ChecklistCard({
  title, items, done, specId, companyId, listType,
}: {
  title: string;
  items: { key: string; label: string }[];
  done: string[];
  specId: string;
  companyId: string;
  listType: "sales" | "tech";
}) {
  const [optimisticDone, toggle] = useOptimistic(done, (prev, key: string) =>
    prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
  );
  const ticked = optimisticDone.length;
  return (
    <Card title={
      <span className="flex items-center gap-2">
        {title}
        <Badge className={ticked === items.length ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}>
          {ticked}/{items.length}
        </Badge>
      </span>
    }>
      <ul className="space-y-2">
        {items.map((item) => {
          const checked = optimisticDone.includes(item.key);
          return (
            <li key={item.key}>
              <form
                action={async () => {
                  toggle(item.key);
                  await toggleChecklistItem(specId, companyId, listType, item.key);
                }}
              >
                <button
                  type="submit"
                  className={cx(
                    "flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-slate-50",
                    checked ? "text-slate-500 line-through" : "text-slate-800",
                  )}
                >
                  <span className={cx(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                    checked ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white",
                  )}>
                    {checked && (
                      <svg className="h-3 w-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </span>
                  {item.label}
                </button>
              </form>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ─── Changelog ───────────────────────────────────────────────────────────────

function ChangelogCard({
  entries, memberNames,
}: {
  entries: BrandSpecChangelog[];
  memberNames: Record<string, string>;
}) {
  if (entries.length === 0) {
    return (
      <Card title="Changelog">
        <p className="text-sm text-slate-400">No changes recorded yet.</p>
      </Card>
    );
  }
  return (
    <Card title={`Changelog (${entries.length})`}>
      <ol className="space-y-3">
        {entries.map((e) => (
          <li key={e.id} className="border-l-2 border-slate-200 pl-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <time>{fmt(e.changed_at)}</time>
              <span>·</span>
              <span className="font-medium text-slate-700">{e.changed_by ? (memberNames[e.changed_by] ?? "—") : "—"}</span>
              <span>·</span>
              <span className="font-medium text-slate-800">{e.field_label}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs">
              {e.old_value && (
                <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700 line-through">{e.old_value}</span>
              )}
              {e.old_value && e.new_value && <span className="text-slate-400">→</span>}
              {e.new_value && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">{e.new_value}</span>
              )}
              {!e.old_value && !e.new_value && <span className="text-slate-400">cleared</span>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ─── Shared helper ───────────────────────────────────────────────────────────

function Def({ term, children, className }: { term: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-slate-500">{term}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}

// ─── Jira ────────────────────────────────────────────────────────────────────

const JIRA_BASE = "https://insixti.atlassian.net";

function jiraStatusColor(status: string | null) {
  if (!status) return "bg-slate-100 text-slate-500";
  const s = status.toLowerCase();
  if (s.includes("progress") || s.includes("active") || s.includes("review")) return "bg-blue-50 text-blue-700";
  if (s.includes("done") || s.includes("closed") || s.includes("resolved") || s.includes("live")) return "bg-emerald-50 text-emerald-700";
  if (s.includes("block") || s.includes("urgent")) return "bg-red-50 text-red-700";
  return "bg-slate-100 text-slate-500";
}

function priorityDot(priority: string | null) {
  if (!priority) return "bg-slate-300";
  const p = priority.toLowerCase();
  if (p === "highest" || p === "critical") return "bg-red-500";
  if (p === "high") return "bg-orange-400";
  if (p === "medium") return "bg-amber-400";
  return "bg-slate-300";
}

// Fields needed for burndown — missing ones get a warning indicator
const BURNDOWN_FIELDS: { key: keyof JiraLink; label: string }[] = [
  { key: "jira_sprint", label: "Sprint" },
  { key: "jira_story_points", label: "Story points" },
  { key: "jira_assignee", label: "Assignee" },
];

function BurndownWarning({ link }: { link: JiraLink }) {
  const missing = BURNDOWN_FIELDS.filter((f) => !link[f.key]);
  if (!missing.length) return null;
  return (
    <div className="mt-1.5 flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-amber-500">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
      <span className="text-xs text-amber-700">
        Missing for burndown: {missing.map((f) => f.label).join(", ")}
      </span>
    </div>
  );
}

function JiraCard({
  companyId,
  links,
}: {
  companyId: string;
  links: JiraLink[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, addAction, adding] = useActionState(async (_: unknown, fd: FormData) => {
    const res = await addJiraLink(_, fd);
    if (res && "ok" in res) formRef.current?.reset();
    return res;
  }, null);
  const [isPending, startTransition] = useTransition();

  const handleRemove = (id: string) => {
    startTransition(() => removeJiraLink(id, companyId));
  };

  const handleRefresh = () => {
    startTransition(() => refreshJiraLinks(companyId));
  };

  return (
    <Card title="Linked Jira Issues">
      {links.length === 0 ? (
        <p className="mb-3 text-sm text-slate-400">No Jira issues linked yet. Add a key below to link this brand to its work items.</p>
      ) : (
        <ul className="mb-4 space-y-3">
          {links.map((l) => (
            <li
              key={l.id}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3"
            >
              <div className="flex items-start gap-3">
                {/* Priority dot */}
                <span
                  className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", priorityDot(l.jira_priority))}
                  title={l.jira_priority ?? "No priority"}
                />
                <div className="min-w-0 flex-1">
                  {/* Row 1: key + status + type */}
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`${JIRA_BASE}/browse/${l.jira_key}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-sm font-semibold text-blue-700 hover:underline"
                    >
                      {l.jira_key}
                      <svg className="ml-1 inline h-3 w-3 opacity-60" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7M7 1h4m0 0v4m0-4L5 7" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </a>
                    {l.jira_status && (
                      <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", jiraStatusColor(l.jira_status))}>
                        {l.jira_status}
                      </span>
                    )}
                    {l.jira_type && (
                      <span className="rounded px-1.5 py-0.5 text-xs text-slate-400 ring-1 ring-slate-200">
                        {l.jira_type}
                      </span>
                    )}
                    {l.jira_epic_key && (
                      <a
                        href={`${JIRA_BASE}/browse/${l.jira_epic_key}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded px-1.5 py-0.5 font-mono text-xs text-violet-600 ring-1 ring-violet-200 hover:underline"
                      >
                        {l.jira_epic_name ?? l.jira_epic_key}
                      </a>
                    )}
                  </div>

                  {/* Summary */}
                  {l.jira_summary && (
                    <p className="mt-1 text-sm font-medium text-slate-700">{l.jira_summary}</p>
                  )}

                  {/* Burndown metadata row */}
                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500">
                    {l.jira_assignee && <span>👤 {l.jira_assignee}</span>}
                    {l.jira_sprint && (
                      <span className={cx(
                        "flex items-center gap-1",
                        l.jira_sprint_state === "active" ? "text-emerald-600 font-medium" : "",
                      )}>
                        🔄 {l.jira_sprint}
                        {l.jira_sprint_end && <span className="text-slate-400">(ends {l.jira_sprint_end})</span>}
                      </span>
                    )}
                    {l.jira_story_points != null && (
                      <span className="font-semibold text-slate-700">⚡ {l.jira_story_points} pts</span>
                    )}
                    {l.jira_due_date && (
                      <span className={new Date(l.jira_due_date) < new Date() && l.jira_status !== "Done" ? "font-medium text-red-600" : ""}>
                        📅 Due {l.jira_due_date}
                      </span>
                    )}
                    {l.jira_labels?.length ? (
                      <span className="flex flex-wrap gap-1">
                        {l.jira_labels.map((lbl) => (
                          <span key={lbl} className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-600">{lbl}</span>
                        ))}
                      </span>
                    ) : null}
                  </div>

                  {/* Burndown warning */}
                  <BurndownWarning link={l} />
                </div>

                <button
                  onClick={() => handleRemove(l.id)}
                  disabled={isPending}
                  className="shrink-0 text-slate-300 hover:text-red-500"
                  title="Unlink"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round"/>
                  </svg>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Add issue */}
      <form ref={formRef} action={addAction} className="flex items-end gap-2">
        <input type="hidden" name="company_id" value={companyId} />
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Add Jira key
            <span className="ml-1 text-slate-400">(sprint, story points &amp; assignee fetched automatically)</span>
          </label>
          <Input name="jira_key" placeholder="KAN-57" className="font-mono uppercase" />
        </div>
        <Button type="submit" disabled={adding}>{adding ? "Linking…" : "Link"}</Button>
      </form>
      {state && "error" in (state as object) && (
        <p className="mt-1.5 text-xs text-red-600">{(state as { error: string }).error}</p>
      )}

      {links.length > 0 && (
        <button
          onClick={handleRefresh}
          disabled={isPending}
          className="mt-3 flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-700"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" strokeLinecap="round"/>
          </svg>
          {isPending ? "Refreshing…" : "Refresh status from Jira"}
        </button>
      )}
    </Card>
  );
}

// ─── Download report ──────────────────────────────────────────────────────────

const STATUS_LABEL_MAP: Record<string, string> = {
  draft: "Draft",
  sales_ready: "Sales Ready",
  tech_active: "Tech Active",
  live: "Live",
};

function buildReportHtml(
  companyName: string,
  spec: BrandSpec,
  changelog: BrandSpecChangelog[],
  memberNames: Record<string, string>,
): string {
  const jiraUrl = process.env.NEXT_PUBLIC_JIRA_URL ?? "https://insixti.atlassian.net";
  const now = new Date().toLocaleString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const ck = (key: string, done: string[]) => (done.includes(key) ? "✓" : "○");
  const bool = (v: boolean | null | undefined) =>
    v === true ? "Yes" : v === false ? "No" : "—";
  const val = (v: string | null | undefined) => v ?? "—";

  const salesRows = SALES_CHECKLIST.map(
    (item) =>
      `<tr><td class="ck ${spec.sales_checklist_done.includes(item.key) ? "done" : "undone"}">${ck(item.key, spec.sales_checklist_done)}</td><td>${item.label}</td></tr>`,
  ).join("");
  const techRows = TECH_CHECKLIST.map(
    (item) =>
      `<tr><td class="ck ${spec.tech_checklist_done.includes(item.key) ? "done" : "undone"}">${ck(item.key, spec.tech_checklist_done)}</td><td>${item.label}</td></tr>`,
  ).join("");
  const clRows = [...changelog].reverse().map(
    (c) =>
      `<tr><td>${new Date(c.changed_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td>${c.changed_by ? (memberNames[c.changed_by] ?? "—") : "—"}</td><td>${c.field_label}</td><td>${c.old_value ?? "—"}</td><td>${c.new_value ?? "—"}</td></tr>`,
  ).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<title>${companyName} — Onboarding Report</title>
<style>
  body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;color:#1e293b;line-height:1.5}
  h1{color:#065f46;margin-bottom:.25rem}
  h2{border-bottom:2px solid #d1fae5;padding-bottom:.25rem;margin-top:2rem;color:#047857;font-size:1rem}
  .meta{color:#64748b;font-size:.875rem;margin-bottom:1.5rem}
  .badge{display:inline-block;padding:.2rem .75rem;border-radius:999px;font-size:.75rem;font-weight:600;background:#d1fae5;color:#065f46}
  dl{display:grid;grid-template-columns:12rem 1fr;gap:.25rem 1rem;font-size:.875rem}
  dt{color:#64748b}dd{margin:0}
  table{width:100%;border-collapse:collapse;font-size:.8rem;margin-top:.5rem}
  th{text-align:left;padding:.5rem .75rem;background:#f8fafc;color:#64748b;font-size:.75rem;font-weight:600;border-bottom:1px solid #e2e8f0}
  td{padding:.4rem .75rem;border-bottom:1px solid #f1f5f9}
  .ck{font-family:monospace;width:1.5rem}.ck.done{color:#059669}.ck.undone{color:#94a3b8}
  @media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style>
</head>
<body>
<h1>${companyName}</h1>
<div class="meta">
  Status: <span class="badge">${STATUS_LABEL_MAP[spec.status] ?? spec.status}</span>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  ${spec.jira_ticket ? `Jira: <a href="${jiraUrl}/browse/${spec.jira_ticket}">${spec.jira_ticket}</a>` : "No Jira ticket"}
  &nbsp;&nbsp;·&nbsp;&nbsp;Generated ${now}
</div>

<h2>Part A — Brand Details</h2>
<dl>
  <dt>Sales owner</dt><dd>${spec.sales_owner_id ? (memberNames[spec.sales_owner_id] ?? "—") : "—"}</dd>
  <dt>Agreed date</dt><dd>${val(spec.agreed_date)}</dd>
  <dt>Myshopify domain</dt><dd>${val(spec.myshopify_domain)}</dd>
  <dt>Regions</dt><dd>${val(spec.regions)}</dd>
  <dt>Approval contact</dt><dd>${val(spec.brand_approval_contact)}</dd>
</dl>

<h2>Part B — Verticals</h2>
<dl>
  <dt>60-min delivery</dt><dd>${spec.vertical_60min ? "Yes" : "No"}${spec.vertical_60min_tech ? ` · Tech: ${spec.vertical_60min_tech}` : ""}</dd>
  <dt>3-hour delivery</dt><dd>${spec.vertical_3hour ? "Yes" : "No"}${spec.vertical_3hour_tech ? ` · Tech: ${spec.vertical_3hour_tech}` : ""}</dd>
  <dt>Same-day delivery</dt><dd>${spec.vertical_sameday ? "Yes" : "No"}${spec.vertical_sameday_tech ? ` · Tech: ${spec.vertical_sameday_tech}` : ""}</dd>
</dl>

<h2>Part C — Agreed Charges</h2>
<p style="font-size:.875rem">${val(spec.charges_notes)}</p>

<h2>Part D — Integration Details</h2>
<dl>
  <dt>D1 Storefront creator</dt><dd>${val(spec.d1_creator)}</dd>
  <dt>D2 Insixti manages checkout</dt><dd>${bool(spec.d2_manages_checkout)}</dd>
  <dt>D3 Fulfillment values by</dt><dd>${val(spec.d3_values_by)}</dd>
  <dt>D4 Allow theme changes</dt><dd>${bool(spec.d4_theme_changes)}</dd>
  <dt>D5 Approval contact</dt><dd>${val(spec.d5_approval)}</dd>
</dl>

<h2>Part E — Stock &amp; Fulfillment</h2>
<dl>
  <dt>Warehouse names</dt><dd>${val(spec.warehouse_names)}</dd>
  <dt>Brand pickup address</dt><dd>${val(spec.brand_pickup_address)}</dd>
  <dt>COD 60-min</dt><dd>${bool(spec.cod_60min)}</dd>
  <dt>COD 3-hour</dt><dd>${bool(spec.cod_3hour)}</dd>
  <dt>COD same-day</dt><dd>${bool(spec.cod_sameday)}</dd>
</dl>

<h2>Sales Pre-handover Checklist</h2>
<table><tbody>${salesRows}</tbody></table>

<h2>Tech Readiness Checklist</h2>
<table><tbody>${techRows}</tbody></table>

${spec.notes ? `<h2>Notes</h2><p style="font-size:.875rem;white-space:pre-wrap">${spec.notes}</p>` : ""}

<h2>Changelog (${changelog.length} entries)</h2>
<table>
  <thead><tr><th>When</th><th>By</th><th>Field</th><th>From</th><th>To</th></tr></thead>
  <tbody>${clRows}</tbody>
</table>
</body></html>`;
}

function DownloadReport({
  companyName,
  spec,
  changelog,
  memberNames,
}: {
  companyName: string;
  spec: BrandSpec;
  changelog: BrandSpecChangelog[];
  memberNames: Record<string, string>;
}) {
  const handleDownload = () => {
    const html = buildReportHtml(companyName, spec, changelog, memberNames);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${companyName.replace(/[^a-z0-9]/gi, "-").toLowerCase()}-onboarding-report.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <button
      onClick={handleDownload}
      className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
      </svg>
      Download report
    </button>
  );
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function OnboardingTab({
  companyName,
  spec,
  changelog,
  team,
  memberNames,
  jiraLinks,
}: {
  companyName: string;
  spec: BrandSpec;
  changelog: BrandSpecChangelog[];
  team: TeamMember[];
  memberNames: Record<string, string>;
  jiraLinks: JiraLink[];
}) {
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <DownloadReport
          companyName={companyName}
          spec={spec}
          changelog={changelog}
          memberNames={memberNames}
        />
      </div>
      <MetaCard spec={spec} />
      <JiraCard companyId={spec.company_id} links={jiraLinks} />
      <PartACard spec={spec} team={team} />
      <PartBCard spec={spec} />
      <PartCCard spec={spec} />
      <PartDCard spec={spec} />
      <PartECard spec={spec} />
      <ChecklistCard
        title="Sales Pre-handover Checklist"
        items={SALES_CHECKLIST}
        done={spec.sales_checklist_done}
        specId={spec.id}
        companyId={spec.company_id}
        listType="sales"
      />
      <ChecklistCard
        title="Tech Readiness Checklist"
        items={TECH_CHECKLIST}
        done={spec.tech_checklist_done}
        specId={spec.id}
        companyId={spec.company_id}
        listType="tech"
      />
      <ChangelogCard entries={changelog} memberNames={memberNames} />
    </div>
  );
}
