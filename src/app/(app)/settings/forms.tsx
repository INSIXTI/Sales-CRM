"use client";

import { useActionState, useRef } from "react";
import { Button, FormError, Input, Select } from "@/components/ui";
import type { ActionState } from "@/lib/errors";
import type { Option, TeamMember } from "@/lib/types";
import { addMember, addOption, renameOption, toggleOption, updateMember } from "./actions";

export function OptionList({ kind, items, canEdit }: { kind: string; items: Option[]; canEdit: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const res = await addOption(kind, prev, fd);
    if (res.ok) ref.current?.reset();
    return res;
  }, {});
  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {items.map((o) => (
          <OptionRow key={o.id} option={o} canEdit={canEdit} />
        ))}
      </ul>
      {canEdit && (
        <form ref={ref} action={action} className="mt-3 flex gap-2">
          <Input name="label" placeholder="Add a value…" aria-label="New value" />
          <Button type="submit" variant="secondary" disabled={pending}>
            Add
          </Button>
        </form>
      )}
      <div className="mt-2">
        <FormError message={state.error} />
      </div>
    </div>
  );
}

function OptionRow({ option, canEdit }: { option: Option; canEdit: boolean }) {
  const [state, action] = useActionState<ActionState, FormData>(renameOption.bind(null, option.id), {});
  if (!canEdit) {
    return <li className={`py-1.5 text-sm ${option.active ? "" : "text-slate-400 line-through"}`}>{option.label}</li>;
  }
  return (
    <li className="py-1.5">
      <div className="flex items-center gap-2">
        <form action={action} className="flex flex-1 gap-2">
          <Input name="label" defaultValue={option.label} aria-label="Value" className={option.active ? "" : "text-slate-400 line-through"} onBlur={(e) => e.currentTarget.form?.requestSubmit()} />
        </form>
        <button type="button" onClick={() => toggleOption(option.id, !option.active)} className="w-14 shrink-0 text-xs text-slate-500 underline">
          {option.active ? "Hide" : "Show"}
        </button>
      </div>
      <FormError message={state.error} />
    </li>
  );
}

export function TeamTable({ team, meId, canEdit }: { team: TeamMember[]; meId: string; canEdit: boolean }) {
  return (
    <ul className="divide-y divide-slate-100">
      {team.map((m) => (
        <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
          <div className="min-w-0 flex-1">
            <div className={`font-medium ${m.active ? "text-slate-900" : "text-slate-400"}`}>{m.full_name}</div>
            <div className="truncate text-xs text-slate-500">
              {m.email} · {m.user_id ? "has signed in" : "not signed in yet"}
            </div>
          </div>
          {canEdit && m.id !== meId ? (
            <form action={updateMember.bind(null, m.id)} className="flex gap-2">
              <Select name="role" defaultValue={m.role} options={[{ value: "rep", label: "Rep" }, { value: "admin", label: "Admin" }]} className="w-24" onChange={(e) => e.currentTarget.form?.requestSubmit()} />
              <Select name="active" defaultValue={String(m.active)} options={[{ value: "true", label: "Active" }, { value: "false", label: "No access" }]} className="w-32" onChange={(e) => e.currentTarget.form?.requestSubmit()} />
            </form>
          ) : (
            <span className="text-xs text-slate-500">{m.role === "admin" ? "Admin" : "Rep"}{m.id === meId && " (you)"}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AddMemberForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const res = await addMember(prev, fd);
    if (res.ok) ref.current?.reset();
    return res;
  }, {});
  return (
    <form ref={ref} action={action} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
      <Input name="full_name" placeholder="Name" aria-label="Name" />
      <Input name="email" type="email" placeholder="name@insixti.com" aria-label="Email" />
      <Select name="role" defaultValue="rep" options={[{ value: "rep", label: "Rep" }, { value: "admin", label: "Admin" }]} aria-label="Role" />
      <Button type="submit" disabled={pending}>
        Add
      </Button>
      <div className="sm:col-span-4">
        <FormError message={state.error} />
        {state.ok && <p className="text-sm text-emerald-700">{state.message}</p>}
      </div>
    </form>
  );
}
