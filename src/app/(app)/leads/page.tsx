import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getLookups, toSelect } from "@/lib/data";
import { STAGES } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { LeadsTable, type LeadRow } from "./LeadsTable";
import type { DealStage } from "@/lib/types";

const PAGE_SIZE = 100;

const SOURCE_LIST_OPTIONS = [
  { value: "main_lead_list", label: "Main Lead List" },
  { value: "big_brand", label: "Big Brand" },
  { value: "list_a", label: "List A" },
  { value: "list_b", label: "List B" },
  { value: "list_c", label: "List C" },
  { value: "list_d", label: "List D" },
  { value: "list_e", label: "List E" },
  { value: "ghosted", label: "Ghosted" },
];

const TIER_OPTIONS = [
  { value: "Mega", label: "Mega" },
  { value: "Mid", label: "Mid" },
  { value: "Small", label: "Small" },
];

type Search = {
  q?: string;
  source?: string;
  stage?: string;
  owner?: string;
  city?: string;
  tier?: string;
  page?: string;
};

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const lookups = await getLookups();
  const supabase = await createClient();
  const page = Math.max(1, Number(sp.page) || 1);

  const filteringDeals = Boolean(sp.stage || sp.owner);
  let query = supabase
    .from("companies")
    .select(
      `id, name, city_id, segment_id, category_id, source_lists, lead_tier, notes,
       deals${filteringDeals ? "!inner" : ""}(id, stage, owner_id, next_step, next_follow_up),
       contacts(full_name, role_type, contact_phones(phone_e164, status, is_primary))`,
      { count: "exact" },
    )
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (sp.q) query = query.ilike("name", `%${sp.q.replace(/[%_]/g, "")}%`);
  if (sp.city) query = query.eq("city_id", sp.city);
  if (sp.source) query = query.contains("source_lists", [sp.source]);
  if (sp.tier) query = query.eq("lead_tier", sp.tier);
  if (sp.stage) query = query.eq("deals.stage", sp.stage);
  if (sp.owner) {
    const me = lookups.activeTeam.find((m) => m.user_id != null);
    query = query.eq("deals.owner_id", sp.owner);
  }

  const { data, count } = await query;

  type RawRow = {
    id: string;
    name: string;
    city_id: string | null;
    segment_id: string | null;
    category_id: string | null;
    source_lists: string[] | null;
    lead_tier: string | null;
    notes: string | null;
    deals: {
      id: string;
      stage: DealStage;
      owner_id: string;
      next_step: string | null;
      next_follow_up: string | null;
    }[];
    contacts: {
      full_name: string;
      role_type: string | null;
      contact_phones: { phone_e164: string; status: string; is_primary: boolean }[];
    }[];
  };

  const raw = (data ?? []) as unknown as RawRow[];

  const rows: LeadRow[] = raw.map((r) => {
    const deal =
      r.deals.find((d) => d.stage !== "won" && d.stage !== "lost") ??
      r.deals[0] ??
      null;

    const contact = r.contacts[0] ?? null;
    const primaryPhone =
      contact?.contact_phones.find((p) => p.is_primary)?.phone_e164 ??
      contact?.contact_phones[0]?.phone_e164 ??
      null;

    return {
      id: r.id,
      name: r.name,
      city_id: r.city_id,
      segment_id: r.segment_id,
      category_id: r.category_id,
      source_lists: r.source_lists ?? [],
      lead_tier: r.lead_tier,
      notes: r.notes,
      deal,
      contact: contact ? { full_name: contact.full_name, role_type: contact.role_type, phone: primaryPhone } : null,
      cityLabel: lookups.optionLabel(r.city_id),
      segmentLabel: lookups.optionLabel(r.segment_id),
      categoryLabel: lookups.optionLabel(r.category_id),
    };
  });

  const hasFilters = !!(sp.q || sp.source || sp.stage || sp.owner || sp.city || sp.tier);
  const totalPages = count != null ? Math.ceil(count / PAGE_SIZE) : 1;

  const pageLink = (p: number) => {
    const params = new URLSearchParams(
      Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][],
    );
    return `/leads?${params}`;
  };

  const clearLink = () => {
    if (sp.page) return `/leads?page=${sp.page}`;
    return "/leads";
  };

  return (
    <div className="flex min-h-0 flex-col">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Leads</h1>
          {count != null && (
            <p className="text-sm text-slate-500">{count} brand{count === 1 ? "" : "s"}{hasFilters ? " (filtered)" : ""}</p>
          )}
        </div>
      </div>

      {/* Filters */}
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <input
          name="q"
          defaultValue={sp.q}
          placeholder="Search brand…"
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm w-48"
        />
        <FilterSelect name="source" value={sp.source} placeholder="All lists" options={SOURCE_LIST_OPTIONS} />
        <FilterSelect name="stage" value={sp.stage} placeholder="All stages" options={STAGES.map((s) => ({ value: s.value, label: s.label }))} />
        <FilterSelect
          name="owner"
          value={sp.owner}
          placeholder="All owners"
          options={toSelect(lookups.activeTeam)}
        />
        <FilterSelect name="city" value={sp.city} placeholder="All cities" options={toSelect(lookups.options.city)} />
        <FilterSelect name="tier" value={sp.tier} placeholder="All tiers" options={TIER_OPTIONS} />
        <button className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm text-white">Apply</button>
        {hasFilters && (
          <Link href={clearLink()} className="px-2 py-1.5 text-sm text-slate-500 underline">
            Clear
          </Link>
        )}
      </form>

      {/* Table */}
      {rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          {hasFilters ? "No brands match these filters." : "No brands imported yet."}
        </div>
      ) : (
        <LeadsTable
          rows={rows}
          owners={lookups.activeTeam.map((m) => ({ id: m.id, full_name: m.full_name }))}
        />
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={pageLink(page - 1)} className="underline">← Previous</Link>
          ) : <span />}
          <span className="text-slate-500">Page {page} of {totalPages}</span>
          {page < totalPages ? (
            <Link href={pageLink(page + 1)} className="underline">Next →</Link>
          ) : <span />}
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  name,
  value,
  placeholder,
  options,
}: {
  name: string;
  value?: string;
  placeholder: string;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      name={name}
      defaultValue={value ?? ""}
      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
