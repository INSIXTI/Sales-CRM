import { GoogleButton } from "./google-button";
import { LoginForm } from "./login-form";

const MESSAGES: Record<string, string> = {
  not_team: "That account isn't on the Insixti sales team, or its access was removed. Ask an admin.",
  auth: "Sign-in didn't complete. Please try again.",
};

// Google sign-in stays available for later: set NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN=true once the OAuth client exists.
const googleEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN === "true";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Insixti</div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Sales CRM</h1>
        </div>
        {error && MESSAGES[error] && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {MESSAGES[error]}
          </p>
        )}
        <LoginForm />
        {googleEnabled && (
          <div className="mt-6 border-t border-slate-100 pt-6">
            <GoogleButton />
          </div>
        )}
      </div>
    </main>
  );
}
