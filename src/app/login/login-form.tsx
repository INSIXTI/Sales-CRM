"use client";

import { useState } from "react";
import { Button, Field, FormError, Input } from "@/components/ui";
import { useFormAction } from "@/lib/use-form-action";
import { setUpAccount, signIn } from "./actions";

export function LoginForm() {
  const [mode, setMode] = useState<"signin" | "setup">("signin");
  const [signInState, signInAction, signingIn] = useFormAction(signIn);
  const [setupState, setupAction, settingUp] = useFormAction(setUpAccount);

  if (mode === "setup") {
    return (
      <form onSubmit={setupAction} className="space-y-4">
        <p className="text-sm text-slate-600">First time? Use the setup code an admin gave you, then choose a password.</p>
        <Field label="Work email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Setup code" hint="Looks like K7Q2-M9PX">
          <Input name="code" autoComplete="off" autoCapitalize="characters" required />
        </Field>
        <Field label="Choose a password" hint="At least 8 characters">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label="Type it again">
          <Input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <FormError message={setupState.error} />
        <Button type="submit" className="w-full" disabled={settingUp}>
          {settingUp ? "Setting up…" : "Set up my account"}
        </Button>
        <button type="button" onClick={() => setMode("signin")} className="w-full text-center text-sm text-slate-500 underline">
          I already have a password
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={signInAction} className="space-y-4">
      <Field label="Work email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormError message={signInState.error} />
      <Button type="submit" className="w-full" disabled={signingIn}>
        {signingIn ? "Signing in…" : "Sign in"}
      </Button>
      <div className="flex justify-between text-sm text-slate-500">
        <button type="button" onClick={() => setMode("setup")} className="underline">
          Set up my account
        </button>
        <span>Forgot it? Ask an admin to reset it.</span>
      </div>
    </form>
  );
}
