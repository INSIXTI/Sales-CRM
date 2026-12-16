"use client";

import { useActionState, useState } from "react";
import { Badge, Button, Field, FormError, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/errors";
import { PHONE_STATUSES, ROLE_TYPES, label } from "@/lib/labels";
import { formatPhone, phoneDigits } from "@/lib/phone";
import type { Contact } from "@/lib/types";
import { addContact, removePhone, setPhoneStatus, updateContact } from "../actions";

type Choice = { value: string; label: string };

function ContactInputs({ contact, sources }: { contact?: Contact; sources: Choice[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Name" required>
        <Input name="full_name" required defaultValue={contact?.full_name ?? ""} />
      </Field>
      <Field label="Designation">
        <Input name="designation" defaultValue={contact?.designation ?? ""} />
      </Field>
      <Field label="Role type">
        <Select name="role_type" defaultValue={contact?.role_type ?? ""} placeholder="—" options={ROLE_TYPES} />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" defaultValue={contact?.email ?? ""} />
      </Field>
      <Field label="On WhatsApp?">
        <Select
          name="has_whatsapp"
          defaultValue={contact?.has_whatsapp == null ? "" : String(contact.has_whatsapp)}
          placeholder="Not known"
          options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]}
        />
      </Field>
      <Field label="Where the number came from">
        <Select name="lead_source_id" defaultValue={contact?.lead_source_id ?? ""} placeholder="—" options={sources} />
      </Field>
      <Field label="Notes" className="sm:col-span-2">
        <Textarea name="notes" defaultValue={contact?.notes ?? ""} />
      </Field>
    </div>
  );
}

export function AddContactForm({ companyId, sources }: { companyId: string; sources: Choice[] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const res = await addContact(companyId, prev, fd);
    if (res.ok) setOpen(false);
    return res;
  }, {});
  if (!open) {
    return (
      <Button variant="secondary" type="button" onClick={() => setOpen(true)}>
        + Add contact
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-3 rounded-lg border border-slate-200 p-3">
      <ContactInputs sources={sources} />
      <Field label="Phone" hint="Separate two numbers with / or a comma. Indian numbers don't need +91.">
        <Input name="phones" inputMode="tel" />
      </Field>
      <FormError message={state.error} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add contact"}
        </Button>
      </div>
    </form>
  );
}

export function ContactCard({ contact, companyId, sources }: { contact: Contact; companyId: string; sources: Choice[] }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const res = await updateContact(contact.id, companyId, prev, fd);
    if (res.ok) setEditing(false);
    return res;
  }, {});
  const phones = [...(contact.contact_phones ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));

  return (
    <li className={`rounded-lg border p-3 ${contact.left_company ? "border-slate-200 bg-slate-50" : "border-slate-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className={`font-medium ${contact.left_company ? "text-slate-500 line-through" : "text-slate-900"}`}>{contact.full_name}</div>
          <div className="text-xs text-slate-500">
            {[contact.designation, contact.role_type && label(ROLE_TYPES, contact.role_type)].filter(Boolean).join(" · ") || "—"}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {contact.left_company && <Badge className="bg-slate-200 text-slate-700">Left company</Badge>}
          <button type="button" onClick={() => setEditing((e) => !e)} className="text-xs text-slate-500 underline">
            {editing ? "Close" : "Edit"}
          </button>
        </div>
      </div>

      <ul className="mt-2 space-y-1.5">
        {phones.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
            <a href={`tel:${p.phone_e164}`} className={`font-medium tabular-nums ${p.status === "valid" || p.status === "unverified" ? "text-slate-900" : "text-slate-400 line-through"}`}>
              {formatPhone(p.phone_e164)}
            </a>
            {contact.has_whatsapp !== false && (
              <a href={`https://wa.me/${phoneDigits(p.phone_e164)}`} target="_blank" rel="noreferrer" className="text-xs text-emerald-700 underline">
                WhatsApp
              </a>
            )}
            <form action={setPhoneStatus.bind(null, p.id, companyId)} className="ml-auto">
              <select
                name="status"
                defaultValue={p.status}
                onChange={(e) => e.currentTarget.form?.requestSubmit()}
                aria-label="Number status"
                className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs"
              >
                {PHONE_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </form>
            {editing && (
              <form action={removePhone.bind(null, p.id, companyId)}>
                <button className="text-xs text-red-600 underline">Remove</button>
              </form>
            )}
          </li>
        ))}
        {contact.email && (
          <li className="text-sm">
            <a href={`mailto:${contact.email}`} className="text-slate-700 underline">
              {contact.email}
            </a>
          </li>
        )}
      </ul>

      {editing && (
        <form action={action} className="mt-3 space-y-3 border-t border-slate-100 pt-3">
          <ContactInputs contact={contact} sources={sources} />
          <Field label="Add phone numbers">
            <Input name="add_phones" inputMode="tel" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="left_company" defaultChecked={contact.left_company} className="accent-emerald-700" />
            Has left the company (keeps the history, marks their numbers)
          </label>
          <FormError message={state.error} />
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save contact"}
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
