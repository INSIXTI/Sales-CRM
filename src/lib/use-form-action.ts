"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { ActionState } from "./errors";

/**
 * Like useActionState, but submits through onSubmit so React does not clear the form
 * afterwards: if saving fails, everything the user typed is still there.
 * Use as <form onSubmit={onSubmit}>.
 */
export function useFormAction(fn: (prev: ActionState, fd: FormData) => Promise<ActionState>) {
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(fn, {});
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, submitter instanceof HTMLElement ? submitter : undefined);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending] as const;
}
