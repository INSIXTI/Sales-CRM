import { GoogleButton } from "./google-button";

const MESSAGES: Record<string, string> = {
  not_team: "That Google account isn't on the Insixti sales team. Ask an admin to add your email in Settings.",
  auth: "Sign-in didn't complete. Please try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="min-h-dvh grid place-items-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Insixti</div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Sales CRM</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in with your @insixti.com Google account.</p>
        </div>
        {error && MESSAGES[error] && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {MESSAGES[error]}
          </p>
        )}
        <GoogleButton />
      </div>
    </main>
  );
}
