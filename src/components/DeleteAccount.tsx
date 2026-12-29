import { useState } from "react";
import { DialogFocus } from "./DialogFocus";

/** Asks once more, then deletes the account. The caller signs the user out when `onDelete` succeeds. */
export function DeleteAccount({ isGuest, onDelete }: { isGuest: boolean; onDelete: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  return (
    <section aria-labelledby="delete-account-title" className="p-5 border border-red-200 rounded-2xl space-y-3">
      <h3 id="delete-account-title" className="font-bold text-gray-900">Delete my account and data</h3>
      <p className="text-sm text-gray-600">
        This removes your profile, CV details, job matches, notes and feedback, and your {isGuest ? "guest session" : "sign-in account"}.
      </p>
      {asking
        ? <ConfirmDeletion confirmLabel="Delete everything" cancelLabel="Keep my account" onConfirm={onDelete} onCancel={() => setAsking(false)} />
        : (
          <button type="button" onClick={() => setAsking(true)}
            className="min-h-12 px-5 rounded-xl border border-red-300 text-red-700 font-bold hover:bg-red-50">
            Delete my account
          </button>
        )}
    </section>
  );
}

/** Guests can't sign back in, so leaving deletes their data. */
export function LeaveGuestDialog({ onLeave, onCancel }: { onLeave: () => Promise<void>; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80] flex items-end sm:items-center justify-center sm:p-6">
      <div role="alertdialog" aria-modal="true" aria-labelledby="leave-guest-title" aria-describedby="leave-guest-text"
        className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-md p-5 sm:p-8 space-y-4">
        <DialogFocus />
        <h2 id="leave-guest-title" className="text-xl font-bold text-gray-900">Leave guest mode?</h2>
        <p id="leave-guest-text" className="text-sm text-gray-600">
          You can't sign back in to a guest session, so your profile and saved jobs will be deleted.
        </p>
        <ConfirmDeletion confirmLabel="Delete and leave" cancelLabel="Stay" onConfirm={onLeave} onCancel={onCancel} closesDialog />
      </div>
    </div>
  );
}

function ConfirmDeletion({ confirmLabel, cancelLabel, onConfirm, onCancel, closesDialog }: {
  confirmLabel: string; cancelLabel: string; onConfirm: () => Promise<void>; onCancel: () => void; closesDialog?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Nothing was confirmed. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-red-700">This can't be undone.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" autoFocus data-dialog-close={closesDialog || undefined} disabled={busy} onClick={onCancel}
          className="min-h-12 px-5 rounded-xl bg-gray-100 text-gray-800 font-bold hover:bg-gray-200 disabled:opacity-60">
          {cancelLabel}
        </button>
        <button type="button" disabled={busy} onClick={confirm}
          className="min-h-12 px-5 rounded-xl bg-red-700 text-white font-bold hover:bg-red-800 disabled:opacity-60">
          {busy ? "Deleting..." : confirmLabel}
        </button>
      </div>
    </div>
  );
}
