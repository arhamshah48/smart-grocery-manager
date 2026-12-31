"use client";

import { useRef } from "react";

/**
 * Names each thing a person does, so the database can tell a retry from doing it again. Sending
 * the same values after a failure keeps the ID. Different values, or success, start a new one.
 */
export function useRequestId() {
  const attempt = useRef<{ values: string; id: string }>(undefined);
  return {
    idFor(values: unknown): string {
      const key = JSON.stringify(values);
      if (attempt.current?.values !== key) attempt.current = { values: key, id: crypto.randomUUID() };
      return attempt.current.id;
    },
    finish() {
      attempt.current = undefined;
    },
  };
}
