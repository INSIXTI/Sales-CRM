import type { ReactNode } from "react";
import { requireMember } from "@/lib/auth";
import { Nav } from "./nav";
import { signOutAction } from "@/app/auth/signout/actions";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const member = await requireMember();
  return (
    <div className="min-h-dvh bg-slate-50 md:flex">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="mb-6 px-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Insixti</div>
          <div className="text-lg font-semibold text-slate-900">Sales CRM</div>
        </div>
        <Nav variant="side" />
        <div className="mt-auto border-t border-slate-100 px-3 pt-4 text-sm">
          <div className="font-medium text-slate-800">{member.full_name}</div>
          <div className="text-xs text-slate-500">{member.role === "admin" ? "Admin" : "Rep"}</div>
          <form action={signOutAction}>
            <button className="mt-2 text-xs text-slate-500 underline hover:text-slate-800">Sign out</button>
          </form>
        </div>
      </aside>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <div className="font-semibold text-slate-900">
          <span className="text-emerald-700">Insixti</span> CRM
        </div>
        <form action={signOutAction}>
          <button className="text-xs text-slate-500">Sign out</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 md:pb-6">{children}</main>
      <Nav variant="bottom" />
    </div>
  );
}
