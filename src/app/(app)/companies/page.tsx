import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getLookups, toSelect } from "@/lib/data";
import { FIT_FLAGS, NO_ANSWER_FLAGS, STAGES, STAGE_LABEL, STAGE_TONE, TRYING_STAGES, formatDate, formatFollowers, label, todayIST } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import type { DealStage, FitFlag, NoAnswerFlag } from "@/lib/types";

const PAGE_SIZE = 50;

interface Row {
  id: string;
  name: string;
  follower_count: number | null;
  fit_flag: FitFlag | null;
  city_id: string | null;
  category_id: string | null;
  deals: {
    id: string;
    stage: DealStage;
    owner_id: string;
    next_step: string | null;
    next_follow_up: string | null;
    attempt_count: number;
    no_answer_flag: NoAnswerFlag | null;
    revisit_date: string | null;
    created_at: string;
  }[];
}

type Search = { q?: string; stage?: string; owner?: string; city?: string; page?: string };

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const lookups = await getLookups();
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();

  const filteringDeals = Boolean(sp.stage || sp.owner);
  let query = supabase
    .from("companies")
    .select(
      `id, name, follower_count, fit_flag, city_id, category_id,
       deals${filteringDeals ? "!inner" : ""}(id, stage, owner_id, next_step, next_follow_up, attempt_count, no_answer_flag, revisit_date, created_at)`,
      { count: "exact" },
    )
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (sp.q) query = query.ilike("name", `%${sp.q.replace(/[%_]/g, "")}%`);
  if (sp.city) query = query.eq("city_id", sp.city);
  if (sp.stage) query = query.eq("deals.stage", sp.stage);
  if (sp.owner) query = query.eq("deals.owner_id", sp.owner === "me" ? me.id : sp.owner);
  const { data, count, error } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const today = todayIST();

  const currentDeal = (r: Row) =>
    r.deals.find((d) => d.stage !== "won" && d.stage !== "lost") ??
    [...r.deals].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  const pageLink = (p: number) => {
    const params = new URLSearchParams(Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `/companies?${params}`;
  };

  return (
    <>
      <PageHeader
        title="Brands"
        subtitle={count != null ? `${count} brand${count === 1 ? "" : "s"}` : undefined}
        actions={<ButtonLink href="/companies/new">+ Add brand</ButtonLink>}
      />

      <form className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5" role="search">
        <input
          name="q"
          defaultValue={sp.q}
          placeholder="Search brand…"
          className="col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-2"
        />
        <FilterSelect name="stage" value={sp.stage} placeholder="All stages" options={STAGES.map((s) => ({ value: s.value, label: s.label }))} />
        <FilterSelect
          name="owner"
          value={sp.owner}
          placeholder="All owners"
          options={[{ value: "me", label: "My deals" }, ...toSelect(lookups.activeTeam)]}
        />
        <FilterSelect name="city" value={sp.city} placeholder="All cities" options={toSelect(lookups.options.city)} />
        <div className="col-span-2 flex gap-2 sm:col-span-5">
          <button className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm text-white">Apply</button>
          {(sp.q || sp.stage || sp.owner || sp.city) && (
            <Link href="/companies" className="px-2 py-1.5 text-sm text-slate-500 underline">
              Clear
            </Link>
          )}
        </div>
      </form>

      {error && <p className="mb-4 text-sm text-red-700">Couldn&apos;t load brands: {error.message}</p>}

      {rows.length === 0 ? (
        <EmptyState>
          {sp.q || sp.stage || sp.owner || sp.city ? "No brands match these filters." : "No brands yet. Add the first one."}
        </EmptyState>
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-2 md:hidden">
            {rows.map((r) => {
              const d = currentDeal(r);
              return (
                <li key={r.id}>
                  <Link href={`/companies/${r.id}`} className="block rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-slate-900">{r.name}</div>
                      {d && <Badge className={STAGE_TONE[d.stage]}>{STAGE_LABEL[d.stage]}</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {lookups.optionLabel(r.city_id)} · {formatFollowers(r.follower_count)} followers
                      {d && <> · {lookups.memberName(d.owner_id)}</>}
                    </div>
                    {d?.stage === "lost" && d.revisit_date && <div className="mt-1 text-xs text-violet-700">Revisit {formatDate(d.revisit_date)}</div>}
                    {d?.next_follow_up && d.stage !== "won" && d.stage !== "lost" && (
                      <div className={`mt-1 text-xs ${d.next_follow_up < today ? "font-medium text-red-700" : "text-slate-600"}`}>
                        {d.next_step} · {formatDate(d.next_follow_up)}
                      </div>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Laptops: table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Brand</th>
                  <th className="px-4 py-2.5 font-medium">Stage</th>
                  <th className="px-4 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 font-medium">Next step</th>
                  <th className="px-4 py-2.5 font-medium">City</th>
                  <th className="px-4 py-2.5 text-right font-medium">Followers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const d = currentDeal(r);
                  const open = d && d.stage !== "won" && d.stage !== "lost";
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <Link href={`/companies/${r.id}`} className="font-medium text-slate-900 hover:text-emerald-700">
                          {r.name}
                        </Link>
                        {r.fit_flag && r.fit_flag !== "good" && (
                          <Badge className="ml-2 bg-slate-100 text-slate-600">{label(FIT_FLAGS, r.fit_flag)}</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {d ? (
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge className={STAGE_TONE[d.stage]}>{STAGE_LABEL[d.stage]}</Badge>
                            {TRYING_STAGES.includes(d.stage) && d.attempt_count > 0 && (
                              <span className="text-xs text-slate-500">×{d.attempt_count}</span>
                            )}
                            {d.no_answer_flag && <Badge className="bg-amber-50 text-amber-800">{NO_ANSWER_FLAGS[d.no_answer_flag]}</Badge>}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{d ? lookups.memberName(d.owner_id) : "—"}</td>
                      <td className="px-4 py-2.5">
                        {open && d.next_follow_up ? (
                          <>
                            <div className="text-slate-800">{d.next_step}</div>
                            <div className={`text-xs ${d.next_follow_up < today ? "font-medium text-red-700" : "text-slate-500"}`}>
                              {d.next_follow_up < today ? "Overdue · " : d.next_follow_up === today ? "Today · " : ""}
                              {formatDate(d.next_follow_up)}
                            </div>
                          </>
                        ) : d?.stage === "lost" && d.revisit_date ? (
                          <span className="text-violet-700">Revisit {formatDate(d.revisit_date)}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{lookups.optionLabel(r.city_id)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{formatFollowers(r.follower_count)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {count != null && count > PAGE_SIZE && (
            <div className="mt-4 flex items-center justify-between text-sm">
              {page > 1 ? <Link href={pageLink(page - 1)} className="underline">← Previous</Link> : <span />}
              <span className="text-slate-500">
                Page {page} of {Math.ceil(count / PAGE_SIZE)}
              </span>
              {page * PAGE_SIZE < count ? <Link href={pageLink(page + 1)} className="underline">Next →</Link> : <span />}
            </div>
          )}
        </>
      )}
    </>
  );
}

function FilterSelect({ name, value, placeholder, options }: { name: string; value?: string; placeholder: string; options: { value: string; label: string }[] }) {
  return (
    <select name={name} defaultValue={value ?? ""} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
