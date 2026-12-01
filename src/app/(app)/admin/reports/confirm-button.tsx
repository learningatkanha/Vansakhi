"use client";

import type { ReactNode } from "react";

/** A one-button form that asks for confirmation first. */
export function ConfirmButton({
  action,
  fields,
  message,
  className,
  children,
}: {
  action: (fd: FormData) => Promise<void>;
  fields: Record<string, string>;
  message: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
