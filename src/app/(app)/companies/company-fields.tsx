"use client";

import { Field, Input, Select, Textarea } from "@/components/ui";
import { DELIVERY_SETUPS, FIT_FLAGS, INVENTORY_MODELS } from "@/lib/labels";
import type { Company, Option, OptionKind } from "@/lib/types";

export type OptionLists = Record<OptionKind, Pick<Option, "id" | "label">[]>;

const opts = (list: Pick<Option, "id" | "label">[]) => list.map((o) => ({ value: o.id, label: o.label }));

/** Company inputs shared by the "Add brand" and "Edit brand" forms. */
export function CompanyFields({
  options,
  company,
  servedCityIds = [],
  onIdentityChange,
}: {
  options: OptionLists;
  company?: Partial<Company>;
  servedCityIds?: string[];
  onIdentityChange?: (field: "name" | "website" | "instagram", value: string) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Brand name" required className="sm:col-span-2">
        <Input name="name" required defaultValue={company?.name ?? ""} onChange={(e) => onIdentityChange?.("name", e.target.value)} autoComplete="off" />
      </Field>
      <Field label="Website">
        <Input name="website" defaultValue={company?.website ?? ""} placeholder="brand.com" onChange={(e) => onIdentityChange?.("website", e.target.value)} />
      </Field>
      <Field label="Instagram handle">
        <Input name="instagram_handle" defaultValue={company?.instagram_handle ?? ""} placeholder="@brand" onChange={(e) => onIdentityChange?.("instagram", e.target.value)} />
      </Field>
      <Field label="Instagram followers" hint="A number, e.g. 53200 or 53.2K">
        <Input name="follower_count" inputMode="decimal" defaultValue={company?.follower_count ?? ""} />
      </Field>
      <Field label="City / HQ">
        <Select name="city_id" defaultValue={company?.city_id ?? ""} placeholder="—" options={opts(options.city)} />
      </Field>
      <Field label="Category">
        <Select name="category_id" defaultValue={company?.category_id ?? ""} placeholder="—" options={opts(options.category)} />
      </Field>
      <Field label="Parent company">
        <Select name="parent_company_id" defaultValue={company?.parent_company_id ?? ""} placeholder="Independent" options={opts(options.parent_company)} />
      </Field>
      <Field label="Inventory model">
        <Select name="inventory_model" defaultValue={company?.inventory_model ?? ""} placeholder="Not known" options={INVENTORY_MODELS} />
      </Field>
      <Field label="Current delivery setup">
        <Select name="delivery_setup" defaultValue={company?.delivery_setup ?? ""} placeholder="Not known" options={DELIVERY_SETUPS} />
      </Field>
      <Field label="Lead source">
        <Select name="lead_source_id" defaultValue={company?.lead_source_id ?? ""} placeholder="—" options={opts(options.lead_source)} />
      </Field>
      <Field label="Fit">
        <Select name="fit_flag" defaultValue={company?.fit_flag ?? ""} placeholder="Not assessed" options={FIT_FLAGS} />
      </Field>
      <Field label="Segment">
        <Select name="segment_id" defaultValue={company?.segment_id ?? ""} placeholder="—" options={opts(options.segment)} />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">Cities they want served</legend>
        <div className="flex flex-wrap gap-2">
          {options.city.map((c) => (
            <label key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-2.5 py-1 text-sm has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
              <input type="checkbox" name="served_city_ids" value={c.id} defaultChecked={servedCityIds.includes(c.id)} className="accent-emerald-700" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Notes" className="sm:col-span-2">
        <Textarea name="notes" defaultValue={company?.notes ?? ""} />
      </Field>
    </div>
  );
}
