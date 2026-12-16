"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/errors";
import { SERVICES, STAGES, formatINR, needsNextStep } from "@/lib/labels";
import type { Deal, DealStage } from "@/lib/types";
import { startNewDeal, updateDeal } from "../actions";

type Choice = { value: string; label: string };

export function DealForm({
  deal,
  companyId,
  team,
  contacts,
  lostReasons,
  today,
}: {
  deal: Deal | null;
  companyId: string;
  team: Choice[];
  contacts: Choice[];
  lostReasons: Choice[];
  today: string;
}) {
  const action = deal ? updateDeal.bind(null, deal.id, companyId) : startNewDeal.bind(null, companyId);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {});
  const [stage, setStage] = useState<DealStage>(deal?.stage ?? "research");
  const [price, setPrice] = useState(deal?.quoted_price_per_order?.toString() ?? "");
  const [orders, setOrders] = useState(deal?.expected_monthly_orders?.toString() ?? "");
  const value = Number(price) * Number(orders);

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Stage" required>
          <Select name="stage" value={stage} onChange={(e) => setStage(e.target.value as DealStage)} options={STAGES} />
        </Field>
        <Field label="Owner" required>
          <Select name="owner_id" required defaultValue={deal?.owner_id ?? ""} placeholder="Pick a rep" options={team} />
        </Field>

        {stage === "lost" && (
          <>
            <Field label="Lost reason" required>
              <Select name="lost_reason_id" required defaultValue={deal?.lost_reason_id ?? ""} placeholder="Pick a reason" options={lostReasons} />
            </Field>
            <Field label="Revisit date" hint="Optional, for “not now” brands">
              <Input type="date" name="revisit_date" defaultValue={deal?.revisit_date ?? ""} />
            </Field>
            <Field label="Lost note" className="sm:col-span-2">
              <Textarea name="lost_note" defaultValue={deal?.lost_note ?? ""} />
            </Field>
          </>
        )}
        {stage === "nurture" && (
          <Field label="Revisit date" required hint="It shows up in follow-ups on this date">
            <Input type="date" name="revisit_date" required min={today} defaultValue={deal?.revisit_date ?? ""} />
          </Field>
        )}

        {needsNextStep(stage) && (
          <>
            <Field label="Next step" required>
              <Input name="next_step" required defaultValue={deal?.next_step ?? ""} placeholder="e.g. Send pitch deck on WhatsApp" />
            </Field>
            <Field label="Next follow-up" required>
              <Input type="date" name="next_follow_up" required defaultValue={deal?.next_follow_up ?? today} />
            </Field>
          </>
        )}
        <Field label="Main contact">
          <Select name="primary_contact_id" defaultValue={deal?.primary_contact_id ?? ""} placeholder="—" options={contacts} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Service interest</legend>
        <div className="flex flex-wrap gap-2">
          {SERVICES.map((s) => (
            <label key={s.value} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-2.5 py-1 text-sm has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
              <input type="checkbox" name="service_interest" value={s.value} defaultChecked={deal?.service_interest.includes(s.value)} className="accent-emerald-700" />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Quoted price per order (₹)">
          <Input name="quoted_price_per_order" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Expected monthly orders">
          <Input name="expected_monthly_orders" inputMode="numeric" value={orders} onChange={(e) => setOrders(e.target.value)} />
        </Field>
        <div>
          <div className="mb-1 text-sm font-medium text-slate-700">Deal value / month</div>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums">{value > 0 ? formatINR(value) : "—"}</div>
        </div>
      </div>

      <FormError message={state.error} />
      <div className="flex items-center justify-end gap-3">
        {state.ok && state.message && <span className="text-sm text-emerald-700">{state.message}</span>}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : deal ? "Save deal" : "Start new deal"}
        </Button>
      </div>
    </form>
  );
}
