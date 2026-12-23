import React from 'react';

export function SourceHealthNotice({message}: {message: string | null}) {
  if (!message) return null;
  return (
    <div role="status" aria-live="polite" aria-atomic="true"
      className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
      <p className="font-bold">Search update</p>
      <p>{message}</p>
    </div>
  );
}
