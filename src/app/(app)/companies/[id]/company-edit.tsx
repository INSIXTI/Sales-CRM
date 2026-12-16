"use client";

import { useActionState, useState } from "react";
import { Button, FormError } from "@/components/ui";
import type { ActionState } from "@/lib/errors";
import type { Company } from "@/lib/types";
import { updateCompany } from "../actions";
import { CompanyFields, type OptionLists } from "../company-fields";
import { DuplicateWarning, useDuplicateCheck } from "../duplicate-warning";

export function CompanyEdit({ company, options, servedCityIds }: { company: Company; options: OptionLists; servedCityIds: string[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateCompany.bind(null, company.id), {});
  const [identity, setIdentity] = useState<{ name?: string; website?: string; instagram?: string }>({});
  const dup = useDuplicateCheck({ ...identity, excludeCompanyId: company.id });
  return (
    <form action={action} className="space-y-4">
      <CompanyFields options={options} company={company} servedCityIds={servedCityIds} onIdentityChange={(f, v) => setIdentity((s) => ({ ...s, [f]: v }))} />
      <DuplicateWarning matches={dup.matches} phoneErrors={[]} />
      <FormError message={state.error} />
      <div className="flex items-center justify-end gap-3">
        {state.ok && state.message && <span className="text-sm text-emerald-700">{state.message}</span>}
        <Button type="submit" disabled={pending || dup.blocked}>
          {pending ? "Saving…" : "Save brand"}
        </Button>
      </div>
    </form>
  );
}
