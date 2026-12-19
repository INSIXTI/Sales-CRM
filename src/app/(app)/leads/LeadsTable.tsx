"use client";

import Link from "next/link";
import { useOptimistic, useTransition, useState } from "react";
import {
  updateCompanyNotes,
  updateLeadTier,
  updateSourceLists,
  updateDealStage,
  updateDealOwner,
  updateDealNextStep,
} from "./actions";
import { STAGE_LABEL, STAGE_TONE } from "@/lib/labels";
import type { DealStage } from "@/lib/types";

const SOURCE_LIST_OPTIONS = [
  { value: "main_lead_list", label: "Main" },
  { value: "big_brand", label: "Big Brand" },
  { value: "list_a", label: "List A" },
  { value: "list_b", label: "List B" },
  { value: "list_c", label: "List C" },
  { value: "list_d", label: "List D" },
  { value: "list_e", label: "List E" },
  { value: "ghosted", label: "Ghosted" },
];

const LEAD_TIER_OPTIONS = [
  { value: "", label: "—" },
  { value: "Mega", label: "Mega" },
  { value: "Mid", label: "Mid" },
  { value: "Micro", label: "Micro" },
  { value: "Small", label: "Small" },
];

// "lost" is excluded — it requires a lost_reason_id which needs the full deal
// form on the company page. Set lost deals there instead.
const STAGES: { value: DealStage; label: string }[] = [
  { value: "research", label: "Research" },
  { value: "to_contact", label: "To contact" },
  { value: "attempting", label: "Attempting" },
  { value: "connected", label: "Connected" },
  { value: "interested", label: "Interested" },
  { value: "meeting_scheduled", label: "Mtg scheduled" },
  { value: "meeting_done", label: "Mtg done" },
  { value: "contract_sent", label: "Contract sent" },
  { value: "nurture", label: "Nurture" },
  { value: "won", label: "Won" },
];

export interface LeadRow {
  id: string;
  name: string;
  city_id: string | null;
  segment_id: string | null;
  category_id: string | null;
  source_lists: string[];
  lead_tier: string | null;
  notes: string | null;
  deal: {
    id: string;
    stage: DealStage;
    owner_id: string;
    next_step: string | null;
    next_follow_up: string | null;
  } | null;
  contact: { full_name: string; role_type: string | null; phone: string | null } | null;
  cityLabel: string;
  segmentLabel: string;
  categoryLabel: string;
}

interface Owner { id: string; full_name: string }

function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${className ?? "bg-slate-100 text-slate-700"}`}>
      {children}
    </span>
  );
}

function SourceListBadge({ value }: { value: string }) {
  const opt = SOURCE_LIST_OPTIONS.find((o) => o.value === value);
  const label = opt?.label ?? value;
  const cls =
    value === "big_brand" ? "bg-purple-100 text-purple-800" :
    value === "ghosted" ? "bg-red-100 text-red-700" :
    value === "main_lead_list" ? "bg-blue-100 text-blue-700" :
    "bg-slate-100 text-slate-600";
  return <Badge className={cls}>{label}</Badge>;
}

function EditableNotes({ id, value }: { id: string; value: string | null }) {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(value ?? "");
  const [pending, start] = useTransition();

  const save = () => {
    setEditing(false);
    if (local === (value ?? "")) return;
    start(() => updateCompanyNotes(id, local));
  };

  if (editing) {
    return (
      <textarea
        autoFocus
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === "Escape") { setEditing(false); setLocal(value ?? ""); } }}
        rows={3}
        className="w-full min-w-[200px] rounded border border-emerald-400 p-1 text-xs outline-none"
      />
    );
  }
  return (
    <div
      onClick={() => setEditing(true)}
      className={`min-h-[1.5rem] cursor-text rounded px-1 text-xs hover:bg-emerald-50 ${pending ? "opacity-50" : ""} ${local ? "text-slate-700" : "text-slate-300"}`}
    >
      {local || "click to edit"}
    </div>
  );
}

function EditableSelect({
  value,
  options,
  onChange,
  className,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  className?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <select
      value={value}
      onChange={(e) => { start(() => onChange(e.target.value)); }}
      disabled={pending}
      className={`rounded border border-transparent bg-transparent py-0.5 text-xs hover:border-slate-300 focus:border-emerald-400 focus:outline-none ${pending ? "opacity-50" : ""} ${className ?? ""}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

function SourceListsEditor({ id, value }: { id: string; value: string[] }) {
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState(value);
  const [pending, start] = useTransition();

  const toggle = (v: string) => {
    const next = local.includes(v) ? local.filter((x) => x !== v) : [...local, v];
    setLocal(next);
    start(() => updateSourceLists(id, next));
  };

  if (!open) {
    return (
      <div onClick={() => setOpen(true)} className="flex cursor-pointer flex-wrap gap-0.5 hover:bg-emerald-50 rounded px-0.5">
        {local.length > 0 ? local.map((v) => <SourceListBadge key={v} value={v} />) : <span className="text-xs text-slate-300">—</span>}
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        className="fixed inset-0 z-10"
        onClick={() => setOpen(false)}
      />
      <div className="absolute left-0 top-0 z-20 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
        <div className="mb-1 text-xs font-semibold text-slate-500">Source lists</div>
        {SOURCE_LIST_OPTIONS.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={local.includes(o.value)}
              onChange={() => toggle(o.value)}
              disabled={pending}
              className="h-3 w-3 accent-emerald-600"
            />
            <span className="text-xs">{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function LeadsTable({ rows, owners }: { rows: LeadRow[]; owners: Owner[] }) {
  const ownerOptions = owners.map((o) => ({ value: o.id, label: o.full_name }));

  const [optimisticRows, setOptimistic] = useOptimistic(rows, (prev, update: Partial<LeadRow> & { id: string }) =>
    prev.map((r) => (r.id === update.id ? { ...r, ...update } : r))
  );

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-xs">
        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-left text-[10px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="whitespace-nowrap px-3 py-2 font-medium">#</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Brand</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">City</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Segment</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Category</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Tier</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Source Lists</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Stage</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Owner</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium min-w-[180px]">Notes</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Next Step</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Contact</th>
            <th className="whitespace-nowrap px-3 py-2 font-medium">Phone</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {optimisticRows.map((r, idx) => (
            <tr key={r.id} className="hover:bg-slate-50/60">
              <td className="px-3 py-1.5 tabular-nums text-slate-400">{idx + 1}</td>
              <td className="whitespace-nowrap px-3 py-1.5">
                <Link href={`/companies/${r.id}`} className="font-medium text-slate-900 hover:text-emerald-700">
                  {r.name}
                </Link>
              </td>
              <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{r.cityLabel}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{r.segmentLabel}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{r.categoryLabel}</td>
              <td className="px-3 py-1.5">
                <EditableSelect
                  value={r.lead_tier ?? ""}
                  options={LEAD_TIER_OPTIONS}
                  onChange={(v) => updateLeadTier(r.id, v)}
                />
              </td>
              <td className="px-3 py-1.5">
                <SourceListsEditor id={r.id} value={r.source_lists ?? []} />
              </td>
              <td className="px-3 py-1.5">
                {r.deal ? (
                  r.deal.stage === "lost" ? (
                    // Lost requires a lost_reason — edit via company page
                    <Link href={`/companies/${r.id}`} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${STAGE_TONE["lost"]}`}>
                      {STAGE_LABEL["lost"]}
                    </Link>
                  ) : (
                    <EditableSelect
                      value={r.deal.stage}
                      options={STAGES}
                      onChange={(v) => updateDealStage(r.deal!.id, v)}
                      className={`rounded px-1 ${STAGE_TONE[r.deal.stage]}`}
                    />
                  )
                ) : <span className="text-slate-300">—</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-1.5">
                {r.deal ? (
                  <EditableSelect
                    value={r.deal.owner_id}
                    options={ownerOptions}
                    onChange={(v) => updateDealOwner(r.deal!.id, v)}
                  />
                ) : <span className="text-slate-300">—</span>}
              </td>
              <td className="px-3 py-1.5 max-w-[240px]">
                <EditableNotes id={r.id} value={r.notes} />
              </td>
              <td className="px-3 py-1.5">
                {r.deal ? (
                  <div className="text-slate-700">
                    {r.deal.next_step && <div>{r.deal.next_step}</div>}
                    {r.deal.next_follow_up && (
                      <div className="text-slate-400">{r.deal.next_follow_up}</div>
                    )}
                  </div>
                ) : <span className="text-slate-300">—</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">
                {r.contact ? (
                  <div>
                    <div className="font-medium text-slate-800">{r.contact.full_name}</div>
                    {r.contact.role_type && <div className="text-slate-400 text-[10px]">{r.contact.role_type}</div>}
                  </div>
                ) : <span className="text-slate-300">—</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-1.5 font-mono text-slate-600">
                {r.contact?.phone ?? <span className="text-slate-300">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
