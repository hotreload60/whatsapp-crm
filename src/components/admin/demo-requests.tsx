"use client";

// Free demo requests from the public website (system admin page).

import { useCallback, useEffect, useState } from "react";
import { Phone, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { WhatsAppIcon } from "@/components/inbox/whatsapp-icon";
import { DEMO_TIME_LABEL, type DemoRequest, type DemoStatus } from "@/lib/demo/request";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<DemoStatus, string> = {
  new: "New",
  contacted: "Contacted",
  done: "Demo done",
  not_interested: "Not interested",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const greeting = (r: DemoRequest) =>
  `https://wa.me/${r.phone}?text=${encodeURIComponent(`Hi ${r.name}, this is Flowza. Thank you for asking for a free demo for ${r.business}. When is a good time to show you?`)}`;

export function DemoRequests() {
  const [rows, setRows] = useState<DemoRequest[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/demo-requests");
      if (!res.ok) throw new Error();
      setRows(((await res.json()) as { requests: DemoRequest[] }).requests);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  async function change(id: string, init: RequestInit) {
    const res = await fetch(`/api/admin/demo-requests/${id}`, { headers: { "content-type": "application/json" }, ...init }).catch(() => null);
    if (!res?.ok) toast.error("That did not save. Please try again.");
    await load();
  }

  const fresh = rows?.filter((r) => r.status === "new").length ?? 0;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="demo-requests-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="demo-requests-title" className="flex items-center gap-2 text-lg font-bold text-foreground">
            Demo requests
            {fresh > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{fresh} new</span>}
          </h2>
          <p className="text-xs text-muted-foreground">People who filled in the free demo form on the website</p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-foreground hover:bg-muted">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {failed ? (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Could not load demo requests. If this is new, run database migration 127 first.</p>
      ) : !rows ? (
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No requests yet. They appear here as soon as someone submits the form.</p>
      ) : (
        <ul className="max-h-[480px] divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card">
          {rows.map((r) => (
            <li key={r.id} className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center", r.status === "new" && "bg-primary/5")}>
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words text-foreground">
                  {r.name} <span className="font-normal text-muted-foreground">· {r.business}</span>
                </p>
                <p className="mt-0.5 text-sm break-words text-muted-foreground">
                  {[
                    `+${r.phone}`,
                    when(r.requested_at),
                    r.best_time && DEMO_TIME_LABEL[r.best_time],
                    r.plan && `${r.plan} plan`,
                    r.campaign,
                    r.times > 1 && `asked ${r.times} times`,
                  ].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a href={greeting(r)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${r.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-emerald-600 hover:bg-muted"><WhatsAppIcon className="h-4 w-4" /></a>
                <a href={`tel:+${r.phone}`} aria-label={`Call ${r.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted"><Phone className="h-4 w-4" /></a>
                <select
                  value={r.status}
                  aria-label={`Status of ${r.name}`}
                  onChange={(e) => {
                    const status = e.target.value as DemoStatus;
                    setRows((all) => all?.map((x) => (x.id === r.id ? { ...x, status } : x)) ?? null);
                    void change(r.id, { method: "PATCH", body: JSON.stringify({ status }) });
                  }}
                  className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                >
                  {(Object.keys(STATUS_LABEL) as DemoStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
                <button type="button" aria-label={`Delete ${r.name}`} onClick={() => window.confirm(`Delete the request from ${r.name}? This cannot be undone.`) && void change(r.id, { method: "DELETE" })} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
