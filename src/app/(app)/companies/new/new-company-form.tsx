"use client";

import { useActionState, useState } from "react";
import { Button, Card, Field, FormError, Input, Select } from "@/components/ui";
import { ROLE_TYPES } from "@/lib/labels";
import type { ActionState } from "@/lib/errors";
import { createCompany } from "../actions";
import { CompanyFields, type OptionLists } from "../company-fields";
import { DuplicateWarning, useDuplicateCheck } from "../duplicate-warning";

export function NewCompanyForm({
  options,
  team,
  meId,
  today,
}: {
  options: OptionLists;
  team: { id: string; full_name: string }[];
  meId: string;
  today: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createCompany, {});
  const [identity, setIdentity] = useState({ name: "", website: "", instagram: "", phones: "" });
  const dup = useDuplicateCheck(identity);

  return (
    <form action={action} className="space-y-4">
      <Card title="Brand">
        <CompanyFields options={options} onIdentityChange={(f, v) => setIdentity((s) => ({ ...s, [f]: v }))} />
      </Card>

      <Card title="First contact (optional)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input name="contact_full_name" autoComplete="off" />
          </Field>
          <Field label="Designation">
            <Input name="contact_designation" placeholder="Co-founder, Head of e-commerce…" />
          </Field>
          <Field label="Role type">
            <Select name="contact_role_type" placeholder="—" options={ROLE_TYPES} />
          </Field>
          <Field label="Phone" hint="Separate two numbers with / or a comma. Indian numbers don't need +91.">
            <Input name="contact_phones" inputMode="tel" onChange={(e) => setIdentity((s) => ({ ...s, phones: e.target.value }))} />
          </Field>
          <Field label="Email">
            <Input name="contact_email" type="email" />
          </Field>
          <Field label="On WhatsApp?">
            <Select name="contact_has_whatsapp" placeholder="Not known" options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]} />
          </Field>
          <Field label="Where the number came from">
            <Select name="contact_lead_source_id" placeholder="Same as brand" options={options.lead_source.map((o) => ({ value: o.id, label: o.label }))} />
          </Field>
        </div>
      </Card>

      <Card title="Deal">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Owner" required hint="One rep only, so nobody double-calls.">
            <Select name="owner_id" required defaultValue={meId} options={team.map((t) => ({ value: t.id, label: t.full_name }))} />
          </Field>
          <Field label="Next step" hint="Defaults to “First call”, or “Find POC” with no contact">
            <Input name="next_step" />
          </Field>
          <Field label="Next follow-up" required>
            <Input name="next_follow_up" type="date" required defaultValue={today} />
          </Field>
        </div>
      </Card>

      <DuplicateWarning matches={dup.matches} phoneErrors={dup.phoneErrors} />
      <FormError message={state.error} />
      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={pending || dup.blocked}>
          {pending ? "Saving…" : "Add brand"}
        </Button>
      </div>
    </form>
  );
}
