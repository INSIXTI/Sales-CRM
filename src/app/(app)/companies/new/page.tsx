import { PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { todayIST } from "@/lib/labels";
import { NewCompanyForm } from "./new-company-form";

export default async function NewCompanyPage() {
  const me = await requireMember();
  const { options, activeTeam } = await getLookups();
  return (
    <>
      <PageHeader title="Add brand" subtitle="The CRM checks for an existing brand, website, Instagram handle or phone number as you type." />
      <NewCompanyForm options={options} team={activeTeam} meId={me.id} today={todayIST()} />
    </>
  );
}
