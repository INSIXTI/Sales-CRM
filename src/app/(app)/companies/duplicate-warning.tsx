"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { DuplicateMatch } from "@/lib/types";
import { checkDuplicates } from "./actions";

const FIELD_LABEL: Record<DuplicateMatch["match_field"], string> = {
  name: "Brand name",
  website: "Website",
  instagram: "Instagram",
  phone: "Phone",
};

export interface DupInput {
  name?: string;
  website?: string;
  instagram?: string;
  phones?: string;
  excludeCompanyId?: string;
}

/** Checks for duplicates 400 ms after typing stops; reports whether an exact match blocks saving. */
export function useDuplicateCheck(input: DupInput) {
  const [matches, setMatches] = useState<DuplicateMatch[]>([]);
  const [phoneErrors, setPhoneErrors] = useState<string[]>([]);
  const seq = useRef(0);
  const key = JSON.stringify(input);

  useEffect(() => {
    const parsed = JSON.parse(key) as DupInput;
    if (!parsed.name && !parsed.website && !parsed.instagram && !parsed.phones) {
      setMatches([]);
      setPhoneErrors([]);
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      const res = await checkDuplicates(parsed);
      if (id === seq.current) {
        setMatches(res.matches);
        setPhoneErrors(res.phoneErrors);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [key]);

  return { matches, phoneErrors, blocked: matches.some((m) => m.match_type === "exact") };
}

export function DuplicateWarning({ matches, phoneErrors }: { matches: DuplicateMatch[]; phoneErrors: string[] }) {
  if (!matches.length && !phoneErrors.length) return null;
  const exact = matches.filter((m) => m.match_type === "exact");
  const similar = matches.filter((m) => m.match_type === "similar");
  return (
    <div className="space-y-2" aria-live="polite">
      {exact.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <div className="font-medium">Already in the CRM, so this can&apos;t be saved:</div>
          <MatchList matches={exact} />
        </div>
      )}
      {similar.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <div className="font-medium">Similar brands already exist. Check before adding:</div>
          <MatchList matches={similar} />
        </div>
      )}
      {phoneErrors.map((e) => (
        <p key={e} className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          {e}
        </p>
      ))}
    </div>
  );
}

function MatchList({ matches }: { matches: DuplicateMatch[] }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {matches.map((m, i) => (
        <li key={i}>
          {FIELD_LABEL[m.match_field]}:{" "}
          <Link href={`/companies/${m.company_id}`} target="_blank" className="font-medium underline">
            {m.company_name}
          </Link>
          {m.detail && <span className="opacity-80"> ({m.detail})</span>}
          {m.owner_name ? <span className="opacity-80"> · owned by {m.owner_name}</span> : <span className="opacity-80"> · no open deal</span>}
        </li>
      ))}
    </ul>
  );
}
