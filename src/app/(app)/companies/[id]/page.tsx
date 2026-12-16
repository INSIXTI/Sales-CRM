import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, cx } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getLookups, toSelect } from "@/lib/data";
import {
  ACTIVITY_TYPES,
  DELIVERY_SETUPS,
  FIT_FLAGS,
  INVENTORY_MODELS,
  NO_ANSWER_FLAGS,
  OUTCOMES,
  STAGE_LABEL,
  STAGE_TONE,
  formatDate,
  formatDateTime,
  formatFollowers,
  formatINR,
  label,
  todayIST,
} from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import type { Activity, BrandSpec, BrandSpecChangelog, Company, Contact, Deal, JiraLink } from "@/lib/types";
import { ActivityForm } from "./activity-form";
import { CompanyEdit } from "./company-edit";
import { AddContactForm, ContactCard } from "./contacts";
import { DealForm } from "./deal-form";
import { OnboardingTab } from "./onboarding-tab";
import { ensureSpec } from "./onboarding-actions";

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireMember();
  const { id } = await params;
  const { tab } = await searchParams;
  const isOnboarding = tab === "onboarding";
  const supabase = await createClient();
  const lookups = await getLookups();

  const [{ data: company }, { data: served }, { data: contacts }, { data: deals }, { data: activities }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", id).maybeSingle<Company>(),
    supabase.from("company_served_cities").select("city_id").eq("company_id", id),
    supabase.from("contacts").select("*, contact_phones(*)").eq("company_id", id).order("left_company").order("created_at"),
    supabase.from("deals").select("*").eq("company_id", id).order("created_at", { ascending: false }),
    supabase.from("activities").select("*").eq("company_id", id).order("occurred_at", { ascending: false }).limit(200),
  ]);
  if (!company) notFound();

  // Onboarding spec (auto-created on first visit to the tab)
  let spec: BrandSpec | null = null;
  let changelog: BrandSpecChangelog[] = [];
  let jiraLinks: JiraLink[] = [];
  if (isOnboarding) {
    const allDealsForSpec = (deals ?? []) as Deal[];
    const wonDeal = allDealsForSpec.find((d) => d.stage === "won") ?? allDealsForSpec[0] ?? null;
    const specId = await ensureSpec(id, wonDeal?.id ?? null);
    const [{ data: specData }, { data: changelogData }, { data: jiraData }] = await Promise.all([
      supabase.from("brand_specs").select("*").eq("id", specId).single<BrandSpec>(),
      supabase.from("brand_spec_changelog").select("*").eq("spec_id", specId).order("changed_at", { ascending: false }).limit(200),
      supabase.from("brand_jira_links").select("*").eq("company_id", id).order("added_at", { ascending: false }),
    ]);
    spec = specData;
    changelog = (changelogData ?? []) as BrandSpecChangelog[];
    jiraLinks = (jiraData ?? []) as JiraLink[];
  }

  const allDeals = (deals ?? []) as Deal[];
  const openDeal = allDeals.find((d) => d.stage !== "won" && d.stage !== "lost") ?? null;
  const pastDeals = allDeals.filter((d) => d !== openDeal);
  const shownDeal = openDeal ?? pastDeals[0] ?? null;
  const contactList = (contacts ?? []) as Contact[];
  const contactChoices = contactList.map((c) => ({ value: c.id, label: c.full_name + (c.left_company ? " (left)" : "") }));
  const contactName = new Map(contactList.map((c) => [c.id, c.full_name]));
  const servedIds = (served ?? []).map((s) => s.city_id as string);
  const sources = toSelect(lookups.options.lead_source);
  const today = todayIST();

  return (
    <>
      <div className="mb-2 text-sm">
        <Link href="/companies" className="text-slate-500 hover:text-slate-800">
          ← Brands
        </Link>
      </div>
      <PageHeader
        title={company.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {shownDeal && <Badge className={STAGE_TONE[shownDeal.stage]}>{STAGE_LABEL[shownDeal.stage]}</Badge>}
            {openDeal?.no_answer_flag && <Badge className="bg-amber-100 text-amber-800">{NO_ANSWER_FLAGS[openDeal.no_answer_flag]}</Badge>}
            {openDeal && <span>Owner: {lookups.memberName(openDeal.owner_id)}</span>}
            {openDeal?.stage === "attempting" && <span>· {openDeal.attempt_count} unanswered attempt{openDeal.attempt_count === 1 ? "" : "s"}</span>}
            {openDeal?.next_follow_up && (
              <span className={openDeal.next_follow_up < today ? "font-medium text-red-700" : ""}>
                · Next: {openDeal.next_step} ({formatDate(openDeal.next_follow_up)})
              </span>
            )}
          </span>
        }
      />

      {/* Tab bar */}
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {[
          { key: "",            label: "Overview" },
          { key: "onboarding",  label: "Tech Onboarding" },
        ].map(({ key, label: tabLabel }) => {
          const active = key === "" ? !isOnboarding : isOnboarding;
          return (
            <Link
              key={key}
              href={key ? `?tab=${key}` : `?`}
              className={cx(
                "px-4 py-2 text-sm font-medium -mb-px border-b-2 transition",
                active
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:text-slate-800",
              )}
            >
              {tabLabel}
            </Link>
          );
        })}
      </div>

      {/* Onboarding tab */}
      {isOnboarding && spec && (
        <OnboardingTab
          companyName={company.name}
          spec={spec}
          changelog={changelog}
          team={lookups.activeTeam}
          memberNames={Object.fromEntries(lookups.activeTeam.map((m) => [m.id, m.full_name]))}
          jiraLinks={jiraLinks}
        />
      )}

      {/* Overview tab */}
      {!isOnboarding && <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title={openDeal ? "Deal" : "Start a new deal"}>
            {!openDeal && shownDeal && (
              <p className="mb-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                The last deal was <strong>{STAGE_LABEL[shownDeal.stage]}</strong>
                {shownDeal.lost_reason_id && <> ({lookups.optionLabel(shownDeal.lost_reason_id)})</>} on {formatDate(shownDeal.closed_at)}.
                Start a new one to work this brand again.
              </p>
            )}
            <DealForm
              key={openDeal?.id ?? "new"}
              deal={openDeal}
              companyId={company.id}
              team={toSelect(lookups.activeTeam)}
              contacts={contactChoices}
              lostReasons={toSelect(lookups.options.lost_reason)}
              today={today}
            />
          </Card>

          <Card title="Log an activity">
            <ActivityForm companyId={company.id} dealId={openDeal?.id ?? null} contacts={contactChoices} defaultContactId={openDeal?.primary_contact_id} />
          </Card>

          <Card title={`Activity (${activities?.length ?? 0})`}>
            {(activities ?? []).length === 0 ? (
              <EmptyState>No calls, messages or meetings logged yet.</EmptyState>
            ) : (
              <ol className="space-y-3">
                {((activities ?? []) as Activity[]).map((a) => (
                  <li key={a.id} className="border-l-2 border-slate-200 pl-3">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="font-medium text-slate-900">{label(ACTIVITY_TYPES, a.type)}</span>
                      {a.outcome && <Badge>{label(OUTCOMES, a.outcome)}</Badge>}
                      {a.contact_id && contactName.get(a.contact_id) && <span className="text-slate-600">with {contactName.get(a.contact_id)}</span>}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatDateTime(a.occurred_at)} · {a.rep_id ? lookups.memberName(a.rep_id) : (a.rep_name ?? "—")}
                      {a.source === "import" && " · from the old sheet"}
                    </div>
                    {a.notes && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{a.notes}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title={`Contacts (${contactList.length})`}>
            <ul className="mb-3 space-y-2">
              {contactList.map((c) => (
                <ContactCard key={c.id} contact={c} companyId={company.id} sources={sources} />
              ))}
            </ul>
            <AddContactForm companyId={company.id} sources={sources} />
          </Card>

          <Card title="Brand details">
            <dl className="mb-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <Detail term="Website">
                {company.website ? (
                  <a href={company.website.startsWith("http") ? company.website : `https://${company.website}`} target="_blank" rel="noreferrer" className="underline">
                    {company.website_domain}
                  </a>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail term="Instagram">
                {company.instagram_handle ? (
                  <a href={`https://instagram.com/${company.instagram_handle.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="underline">
                    {company.instagram_handle}
                  </a>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail term="Followers">
                {formatFollowers(company.follower_count)}
                {company.followers_updated_at && <span className="text-xs text-slate-400"> · {formatDate(company.followers_updated_at)}</span>}
              </Detail>
              <Detail term="City / HQ">{lookups.optionLabel(company.city_id)}</Detail>
              <Detail term="Category">{lookups.optionLabel(company.category_id)}</Detail>
              <Detail term="Parent">{company.parent_company_id ? lookups.optionLabel(company.parent_company_id) : "Independent"}</Detail>
              <Detail term="Inventory">{label(INVENTORY_MODELS, company.inventory_model)}</Detail>
              <Detail term="Delivery">{label(DELIVERY_SETUPS, company.delivery_setup)}</Detail>
              <Detail term="Fit">{label(FIT_FLAGS, company.fit_flag)}</Detail>
              <Detail term="Lead source">{lookups.optionLabel(company.lead_source_id)}</Detail>
              <Detail term="Wants served">{servedIds.length ? servedIds.map((c) => lookups.optionLabel(c)).join(", ") : "—"}</Detail>
              <Detail term="Segment">{lookups.optionLabel(company.segment_id)}</Detail>
            </dl>
            <details>
              <summary className="cursor-pointer text-sm font-medium text-emerald-700">Edit brand details</summary>
              <div className="mt-3">
                <CompanyEdit company={company} options={lookups.options} servedCityIds={servedIds} />
              </div>
            </details>
          </Card>

          {pastDeals.length > 0 && (
            <Card title="Past deals">
              <ul className="space-y-2 text-sm">
                {pastDeals.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-2">
                    <Badge className={STAGE_TONE[d.stage]}>{STAGE_LABEL[d.stage]}</Badge>
                    <span className="text-slate-600">
                      {formatDate(d.closed_at)} · {lookups.memberName(d.owner_id)}
                      {d.lost_reason_id && <> · {lookups.optionLabel(d.lost_reason_id)}</>}
                      {d.deal_value != null && <> · {formatINR(d.deal_value)}/month</>}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>}
    </>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{term}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}
