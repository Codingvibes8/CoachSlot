"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

import type { ActionState } from "@/lib/action-state";

/** Surfaces server-action results as toasts. */
export function ActionToast({ state, successMessage }: { state: ActionState; successMessage?: string }) {
  const lastMessage = useRef<string>("");

  useEffect(() => {
    if (state.status === "idle" || !state.message) return;
    const key = `${state.status}:${state.message}`;
    if (lastMessage.current === key) return;
    lastMessage.current = key;

    if (state.status === "error") {
      toast.error(state.message);
    } else {
      toast.success(successMessage ?? state.message);
    }
  }, [state, successMessage]);

  return null;
}

export function FieldError({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null;
  return <p className="text-[12px] text-red-300">{errors[0]}</p>;
}
