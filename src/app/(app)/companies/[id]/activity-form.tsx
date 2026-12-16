"use client";

import { useActionState, useRef, useState } from "react";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/errors";
import { ACTIVITY_TYPES, OUTCOMES } from "@/lib/labels";
import type { ActivityType } from "@/lib/types";
import { logActivity } from "../actions";

export function ActivityForm({
  companyId,
  dealId,
  contacts,
  defaultContactId,
}: {
  companyId: string;
  dealId: string | null;
  contacts: { value: string; label: string }[];
  defaultContactId?: string | null;
}) {
  const [type, setType] = useState<ActivityType>("call");
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const res = await logActivity(companyId, dealId, prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, {});
  const outcomes = OUTCOMES.filter((o) => o.for.includes(type));

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Activity type">
        {ACTIVITY_TYPES.map((t) => (
          <label key={t.value} className="cursor-pointer rounded-full border border-slate-300 px-3 py-1 text-sm has-[:checked]:border-emerald-700 has-[:checked]:bg-emerald-700 has-[:checked]:text-white">
            <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="sr-only" />
            {t.label}
          </label>
        ))}
      </div>
      {outcomes.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Outcome">
          {outcomes.map((o) => (
            <label key={o.value} className="cursor-pointer rounded-full border border-slate-300 px-3 py-1 text-sm has-[:checked]:border-slate-800 has-[:checked]:bg-slate-800 has-[:checked]:text-white">
              <input type="radio" name="outcome" value={o.value} className="sr-only" />
              {o.label}
            </label>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Contact">
          <Select name="contact_id" defaultValue={defaultContactId ?? ""} placeholder="—" options={contacts} />
        </Field>
        <Field label="When" hint="Leave empty for now">
          <Input type="datetime-local" name="occurred_at" />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea name="notes" placeholder="What was said, what they asked for…" />
      </Field>
      {dealId && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Update next step (optional)">
            <Input name="next_step" />
          </Field>
          <Field label="Update follow-up date (optional)">
            <Input type="date" name="next_follow_up" />
          </Field>
        </div>
      )}
      <FormError message={state.error} />
      <div className="flex items-center justify-end gap-3">
        {state.ok && <span className="text-sm text-emerald-700">{state.message}</span>}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Log activity"}
        </Button>
      </div>
    </form>
  );
}
