"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Admin > Review: deletes a listing from the database after typing DELETE to confirm. This cannot be undone. */
export function AdminDeleteOpportunity({ id, title }: { id: string; title: string }): React.JSX.Element {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  const remove = (): void => {
    setMessage("");
    startTransition(async () => {
      const response = await fetch(`/api/v1/admin/opportunities/${id}`, { method: "DELETE" }).catch(() => null);
      if (!response) { setMessage("Could not connect. Check your connection and try again."); return; }
      if (response.ok) { setOpen(false); router.refresh(); return; }
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      setMessage(payload?.error?.message ?? "It could not be deleted. Refresh and try again.");
    });
  };

  if (!open) {
    return <button type="button" className="button-secondary !min-h-10 !px-4 !text-[#B3261E]" aria-label={`Delete ${title}`} onClick={() => setOpen(true)}>Delete</button>;
  }
  return <div className="flex min-w-[220px] flex-col gap-2">
    <p className="text-xs font-semibold text-ink">Delete “{title}” for good? Saves and matches for it are removed too. This can&apos;t be undone.</p>
    <label className="text-xs font-semibold text-navy">
      Type DELETE to confirm
      <input className="field mt-1 !min-h-10 !text-[13px]" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="button !min-h-9 !bg-[#B3261E] !px-4 !text-[13px] !text-white" disabled={typed !== "DELETE" || pending} onClick={remove}>{pending ? "Deleting…" : "Delete for good"}</button>
      <button type="button" className="button-secondary !min-h-9 !px-4 !text-[13px]" disabled={pending} onClick={() => { setOpen(false); setTyped(""); setMessage(""); }}>Cancel</button>
    </div>
    {message && <p role="status" className="text-xs font-semibold text-[#9B1C1C]">{message}</p>}
  </div>;
}
