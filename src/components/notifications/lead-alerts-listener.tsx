"use client";

// Headless. A lost / closed lead wrote back (notification 'lead_returned',
// migration 061): pop it up top-right for the people it was sent to, with
// a button to open the chat. Mounted once in the dashboard shell.

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";
import { getNotificationPermission, readBrowserNotifyPref } from "@/lib/notifications/browser-notify";
import { notificationsAccountFilter } from "@/lib/notifications/unread-count";
import { workspaceTitle } from "@/lib/notifications/workspace";
import { playAlertSound } from "@/lib/notifications/sound";

export function LeadAlertsListener() {
  const { accountId, account } = useAuth();
  const workspaceRef = useRef(account?.name);
  const t = useTranslations("Callbacks");
  const router = useRouter();
  const tRef = useRef(t);
  const routerRef = useRef(router);
  useEffect(() => {
    tRef.current = t;
    routerRef.current = router;
    workspaceRef.current = account?.name;
  }, [t, router, account?.name]);

  useEffect(() => {
    if (!accountId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`lead-returned-alerts:${accountId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: notificationsAccountFilter(accountId) }, (payload) => {
        const n = payload.new as { account_id?: string; type?: string; title?: string; body?: string | null; conversation_id?: string | null };
        if (n.type !== "lead_returned" || n.account_id !== accountId) return;
        const title = workspaceTitle(workspaceRef.current, n.title ?? "");
        const open = () => routerRef.current.push(n.conversation_id ? `/inbox?c=${n.conversation_id}` : "/notifications");
        toast(`💬 ${title}`, {
          description: n.body ?? undefined,
          duration: 20_000,
          action: { label: tRef.current("openChat"), onClick: open },
        });
        // One sound per alert: desktop notification (OS sound) or the in-app chime.
        let desktopShown = false;
        if (readBrowserNotifyPref() && getNotificationPermission() === "granted" && document.visibilityState !== "visible") {
          try {
            const d = new window.Notification(title, { body: n.body ?? undefined, tag: `lead-returned-${n.conversation_id ?? ""}` });
            d.onclick = () => {
              window.focus();
              open();
            };
            desktopShown = true;
          } catch {
            // needs a service worker on some browsers
          }
        }
        if (!desktopShown) playAlertSound({ urgent: true });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [accountId]);

  return null;
}
