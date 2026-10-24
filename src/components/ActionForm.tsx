"use client";

import { AlertTriangle } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef, type ReactNode } from "react";
import type { ActionState, FormAction } from "@/lib/action-state";
import { Alert } from "./Alert";
import { useToast } from "./Toast";

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel: string;
  /** Red confirm button for destructive actions */
  danger?: boolean;
}

interface Props {
  action: FormAction;
  children: ReactNode;
  className?: string;
  /** Ask for confirmation in a dialog before submitting */
  confirm?: ConfirmOptions;
  /** "toast" for quick actions, "inline" for forms people fill in (errors stay next to the fields) */
  feedback?: "toast" | "inline";
  resetOnSuccess?: boolean;
  /** Restore the fields' original values when the action fails (e.g. an auto-saving select) */
  resetOnError?: boolean;
}

export function ActionForm({ action, children, className, confirm, feedback = "toast", resetOnSuccess, resetOnError }: Props) {
  const toast = useToast();
  // Toast as soon as the action returns: the form itself may be gone by then
  // (e.g. "Mă înscriu" is replaced by the member's name after a successful sign-up).
  const withToast = useCallback(
    async (prev: ActionState, formData: FormData) => {
      const result = await action(prev, formData);
      if (feedback === "toast") {
        if (result.error) toast("error", result.error);
        else if (result.ok) toast("success", result.ok);
      }
      return result;
    },
    [action, feedback, toast],
  );
  const [state, formAction] = useActionState<ActionState, FormData>(withToast, {});
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmed = useRef(false);

  useEffect(() => {
    if (state.ok && resetOnSuccess) formRef.current?.reset();
    if (state.error && resetOnError) formRef.current?.reset();
  }, [state, resetOnSuccess, resetOnError]);

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        className={className}
        onSubmit={(e) => {
          if (confirm && !confirmed.current) {
            e.preventDefault();
            dialogRef.current?.showModal();
          }
          confirmed.current = false;
        }}
      >
        {children}
      </form>
      {feedback === "inline" && state.error && <Alert kind="error" className="mt-3">{state.error}</Alert>}
      {feedback === "inline" && state.ok && <Alert kind="success" className="mt-3">{state.ok}</Alert>}

      {confirm && (
        <dialog
          ref={dialogRef}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 shadow-xl"
          onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
        >
          <div className="p-5">
            <div className="flex gap-3">
              {confirm.danger && (
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100">
                  <AlertTriangle className="size-5 text-red-700" />
                </div>
              )}
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{confirm.title}</h2>
                {confirm.body && <p className="mt-1 text-sm text-slate-700">{confirm.body}</p>}
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-secondary" onClick={() => dialogRef.current?.close()}>
                Renunță
              </button>
              <button
                type="button"
                autoFocus
                className={`btn ${confirm.danger ? "btn-danger" : "btn-primary"}`}
                onClick={() => {
                  dialogRef.current?.close();
                  confirmed.current = true;
                  formRef.current?.requestSubmit();
                }}
              >
                {confirm.confirmLabel}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
