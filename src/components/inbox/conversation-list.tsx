"use client";

import { memo, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useIncrementalList } from "@/hooks/use-incremental-list";
import { PageGuide } from "@/components/guide/page-guide";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { matchesContactFilters } from "@/lib/inbox/conversations";
import { applyInboxFilter, type InboxFilter } from "@/lib/inbox/inbox-filters";
import { chatTime, createInboxLoader, fetchChats, type InboxLoader } from "@/lib/inbox/load-conversations";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { cn } from "@/lib/utils";
import type { Conversation, ConversationStatus, Tag } from "@/types";
import { Search, ChevronDown, X, Ban, SquarePen } from "lucide-react";
import { NewChat } from "@/components/inbox/new-chat";
import { WhatsAppIcon } from "@/components/inbox/whatsapp-icon";
import { isContactUnsubscribed, OPT_OUT_REVIEW_TAG } from "@/lib/contacts/unsubscribe";
import { formatDistanceToNow } from "date-fns";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SearchNote } from '@/components/search/search-note';
import { smartFilter, type SearchNote as Note } from '@/lib/search/smart';

interface ConversationListProps {
  activeConversationId: string | null;
  onSelect: (conversation: Conversation) => void;
  /** Every chat loaded so far, newest first (more than the current filter shows). */
  conversations: Conversation[];
  /** Add these chats, or with `replace` start over with them. */
  onConversationsLoaded: (conversations: Conversation[], replace: boolean) => void;
  /**
   * Increment to force the fetch effect below to refire. The parent
   * bumps this on realtime reconnect / tab visibility → visible so the
   * list catches up on any events sent while the WS was disconnected
   * or the tab was throttled. Optional so existing callers keep working.
   */
  resyncToken?: number;
  initialFilter?: InboxFilter;
  /** A chat was started here: open it. */
  onOpenChat: (conversationId: string) => void;
}

/** What the database has answered for one filter + search. */
interface Loaded {
  key: string;
  pages: number;
  done: boolean;
  failed: boolean;
  edge: number | null;
  /** Chats found by the search. */
  ids: Set<string>;
  note: Note;
}

const FULL_RELOAD_MS = 10 * 60_000;
/** Most changed chats one refresh reads. */
const MAX_CHANGED = 500;

const STATUS_COLORS: Record<ConversationStatus, string> = {
  open: "bg-primary",
  pending: "bg-amber-500",
  closed: "bg-muted-foreground",
};


export function ConversationList({
  activeConversationId,
  onSelect,
  conversations,
  onConversationsLoaded,
  resyncToken = 0,
  initialFilter = "all",
  onOpenChat,
}: ConversationListProps) {
  const t = useTranslations("Inbox.conversationList");
  const { user, accountId, canSendMessages, can } = useAuth();
  const [starting, setStarting] = useState(false);
  const userId = user?.id ?? null;
  
  const FILTER_OPTIONS: { label: string; value: InboxFilter }[] = useMemo(() => [
    { label: t("filterAll"), value: "all" },
    { label: t("filterUnread"), value: "unread" },
    { label: t("filterWaiting"), value: "waiting" },
    { label: t("filterUnassigned"), value: "unassigned" },
    { label: "My leads", value: "my_leads" },
    { label: t("filterExpiring"), value: "expiring" },
    { label: t("filterOpen"), value: "open" },
    { label: t("filterPending"), value: "pending" },
    { label: t("filterClosed"), value: "closed" },
  ], [t]);

  const [search, setSearch] = useState("");
  // What the database is asked for: once the typing pauses.
  const [searched, setSearched] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSearched(search.trim()), search.trim() ? 300 : 0);
    return () => window.clearTimeout(id);
  }, [search]);
  const [filter, setFilter] = useState<InboxFilter>(initialFilter);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  // Contact-based filters (issue #272). Tags use OR logic (a conversation
  // matches if its contact carries any selected tag), consistent with
  // Broadcast audience filtering. Company is an exact match on the field.
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  /** Company → how it is written in the contacts (with or without spaces around it). */
  const [companySpellings, setCompanySpellings] = useState<Map<string, string[]>>(new Map());

  // Keep the latest callback in a ref so the fetch effect below can
  // have a stable, empty-dep identity. Previously the fetch useCallback
  // depended on `onConversationsLoaded`, which depends on the parent's
  // `deepLinkConvId` — so every URL change (including one the parent
  // triggered via router.replace after a click) caused a fresh
  // conversations fetch. That extra refetch was the trigger for the
  // deep-link auto-select running a second time and wiping the active
  // thread's messages.
  // Mutation lives in an effect (not render) per React 19's refs rule;
  // the fetch runs once on mount so it's fine to read the slightly
  // older value — the very next render updates the ref for any
  // subsequent async completion.
  const onConversationsLoadedRef = useRef(onConversationsLoaded);
  useEffect(() => {
    onConversationsLoadedRef.current = onConversationsLoaded;
  });

  // The database applies the filter and the search (load-conversations.ts),
  // so a chat is found however old it is; older chats load on scroll.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const loaderRef = useRef<{ key: string; loader: InboxLoader; busy: boolean; started: boolean; replace: boolean } | null>(null);
  const lastSyncRef = useRef<{ at: number; full: number } | null>(null);

  const viewKey = JSON.stringify([accountId, userId, filter, selectedTagIds, selectedCompany, searched]);
  // Null while it loads, and while the search is still being typed.
  const current = search.trim() === searched && loaded?.key === viewKey ? loaded : null;

  const loadMore = useCallback(async () => {
    const mine = loaderRef.current;
    if (!mine || mine.busy) return;
    mine.busy = true;
    const startedAt = Date.now();
    try {
      const page = await mine.loader.next();
      if (loaderRef.current !== mine) return;
      const first = !mine.started;
      mine.started = true;
      onConversationsLoadedRef.current(page.rows, first && mine.replace);
      if ((first && mine.replace) || !lastSyncRef.current) lastSyncRef.current = { at: startedAt, full: startedAt };
      setLoaded((prev) => {
        const before = !first && prev?.key === mine.key ? prev : null;
        return {
          key: mine.key,
          pages: (before?.pages ?? 0) + 1,
          done: page.done,
          failed: false,
          edge: page.edge,
          ids: new Set([...(before?.ids ?? []), ...page.rows.map((c) => c.id)]),
          note: page.note,
        };
      });
    } catch (error) {
      if (loaderRef.current !== mine) return;
      console.error("Failed to load conversations:", (error as { message?: string })?.message ?? error);
      setLoaded((prev) =>
        mine.started && prev?.key === mine.key
          ? { ...prev, failed: true }
          : { key: mine.key, pages: 0, done: false, failed: true, edge: null, ids: new Set(), note: null },
      );
    } finally {
      mine.busy = false;
    }
  }, []);

  const start = useCallback(
    (replace: boolean) => {
      if (!accountId || !userId) return;
      const loader = createInboxLoader(createClient(), {
        accountId,
        userId,
        view: {
          filter,
          tagIds: selectedTagIds,
          companies: selectedCompany === null ? null : (companySpellings.get(selectedCompany) ?? [selectedCompany]),
          search: searched,
        },
      });
      loaderRef.current = { key: viewKey, loader, busy: false, started: false, replace };
      void loadMore();
    },
    [accountId, userId, filter, selectedTagIds, selectedCompany, companySpellings, searched, viewKey, loadMore],
  );
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });

  useEffect(() => {
    startRef.current(false);
  }, [viewKey]);

  const retry = useCallback(() => {
    setLoaded((prev) => (prev ? { ...prev, failed: false } : prev));
    void loadMore();
  }, [loadMore]);

  // Resync (focus / reconnect / refresh): only the chats changed since the
  // last load (updated_at moves on every new message / status change). Start
  // over at most every 10 min, to pick up contact-only edits and removals.
  useEffect(() => {
    if (!resyncToken) return;
    const last = lastSyncRef.current;
    const startedAt = Date.now();
    if (!last || startedAt - last.full >= FULL_RELOAD_MS) {
      startRef.current(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await createClient()
        .from("conversations")
        .select("id")
        .gte("updated_at", new Date(last.at - 60_000).toISOString())
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(MAX_CHANGED);
      if (cancelled) return;
      if (error) {
        console.error("Failed to refresh conversations:", error.message);
        return;
      }
      // Too many to catch up with: start over.
      if (data.length === MAX_CHANGED) return startRef.current(true);
      const changed = await fetchChats(createClient(), data.map((c) => c.id)).catch((e) => {
        console.error("Failed to refresh conversations:", e?.message ?? e);
        return null;
      });
      if (cancelled || !changed) return;
      onConversationsLoadedRef.current(changed, false);
      if (lastSyncRef.current === last) lastSyncRef.current = { at: startedAt, full: last.full };
    })();
    return () => {
      cancelled = true;
    };
  }, [resyncToken]);

  // Team names, to show each lead's caller on its chat (086).
  const [names, setNames] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("profiles").select("user_id, full_name");
      if (!cancelled && data) {
        setNames(new Map(data.map((p) => [p.user_id as string, ((p.full_name as string) || "").trim()])));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Tag definitions for the filter picker — loaded once so labels/colours
  // stay stable regardless of which conversations happen to be loaded.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("tags").select("*").order("name");
      if (!cancelled && data) setTags(data as Tag[]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Companies to filter by: there's no companies table, so read them from
  // the contacts that have a chat.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    fetchAll<{ company: string | null }>((from, to) =>
      supabase
        .from("contacts")
        .select("company, conversations!inner(id)")
        .not("company", "is", null)
        .neq("company", "")
        .order("id")
        .range(from, to),
    )
      .then((rows) => {
        if (cancelled) return;
        const map = new Map<string, string[]>();
        for (const { company } of rows) {
          const name = company?.trim();
          if (!company || !name) continue;
          const spellings = map.get(name) ?? [];
          if (!spellings.includes(company)) map.set(name, [...spellings, company]);
        }
        setCompanySpellings(map);
      })
      .catch((e) => console.error("Failed to load companies:", e?.message ?? e));
    return () => {
      cancelled = true;
    };
  }, []);
  const companies = useMemo(
    () => [...companySpellings.keys()].sort((a, b) => a.localeCompare(b)),
    [companySpellings],
  );

  const tagsById = useMemo(() => {
    const m = new Map<string, Tag>();
    for (const t of tags) m.set(t.id, t);
    return m;
  }, [tags]);

  const { rows: filtered, note: searchNote } = useMemo(() => {
    let result = applyInboxFilter(conversations, filter, now, userId);

    // Contact-based filters (tags via OR logic, exact company match).
    if (selectedTagIds.length > 0 || selectedCompany !== null) {
      result = result.filter((c) =>
        matchesContactFilters(c, {
          tagIds: selectedTagIds,
          company: selectedCompany,
        })
      );
    }

    // Newest first; "waiting" and "expiring" come longest waiting first.
    if (filter !== "waiting" && filter !== "expiring")
      result = [...result].sort((a, b) => chatTime(b) - chatTime(a));

    if (search.trim()) {
      // The database's answer, or until it is here what is already loaded.
      if (current?.pages) return { rows: result.filter((c) => current.ids.has(c.id)), note: current.note };
      return smartFilter(result, search, {
        text: (c) => [c.contact?.name, c.last_message_text],
        phone: (c) => c.contact?.phone,
        tags: (c) => c.contact?.tags ?? [],
        names: (c) => [c.contact?.name],
      });
    }

    // An older chat known from elsewhere (a search, a link) waits until the
    // list has reached its place.
    const edge = current?.edge ?? null;
    if (edge !== null) result = result.filter((c) => chatTime(c) >= edge);
    return { rows: result, note: null };
  }, [conversations, filter, now, userId, search, current, selectedTagIds, selectedCompany]);
  const settled = Boolean(current?.done);
  const failed = Boolean(current?.failed);

  // Draw rows as the user scrolls (the list can hold thousands of chats).
  const {
    visible: visibleConversations,
    hasMore: hasMoreRows,
    sentinelRef,
  } = useIncrementalList(filtered, {
    step: 50,
    onEnd: () => {
      if (current) void loadMore();
    },
    resetKey: `${filter}|${search}|${selectedTagIds.join(",")}|${selectedCompany ?? ""}`,
  });

  const toggleTag = useCallback((id: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  }, []);

  const clearContactFilters = useCallback(() => {
    setSelectedTagIds([]);
    setSelectedCompany(null);
  }, []);

  const hasContactFilters = selectedTagIds.length > 0 || selectedCompany !== null;

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearch(e.target.value);
    },
    []
  );

  const handleSelect = useCallback(
    (conv: Conversation) => {
      onSelect(conv);
    },
    [onSelect]
  );

  // Nothing of this filter / search arrived: say so above the chats that
  // happen to be loaded. Otherwise where the older chats would follow.
  const failedAtTop = !current?.pages;
  const loadFailed = (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-6 text-center">
      <p className="text-sm text-muted-foreground">{t("loadFailed")}</p>
      <Button variant="outline" size="sm" onClick={retry}>
        {t("tryAgain")}
      </Button>
    </div>
  );

  const activeFilter = FILTER_OPTIONS.find((o) => o.value === filter);

  if (starting)
    return (
      <div className="wa-panel flex h-full w-full flex-col border-r border-border lg:w-80">
        <NewChat
          onClose={() => setStarting(false)}
          onOpened={(id) => {
            setStarting(false);
            onOpenChat(id);
          }}
        />
      </div>
    );

  return (
    // w-full on mobile so the list occupies the whole viewport when it's
    // the single pane showing; fixed 320px on desktop where it shares the
    // row with the thread + contact sidebar.
    <div className="wa-panel flex h-full w-full flex-col border-r border-border lg:w-80">
      <div className="flex items-center gap-2 px-4 pt-3">
        <WhatsAppIcon className="h-6 w-6 text-[#25d366]" />
        <span className="text-lg font-bold tracking-tight text-[#00a884]">WhatsApp</span>
        {canSendMessages && can("inbox", "edit") && (
          <Button size="sm" onClick={() => setStarting(true)} className="ml-auto h-8 gap-1.5 rounded-full bg-[#008069] px-3 text-white hover:bg-[#006e5a]">
            <SquarePen className="h-4 w-4" />
            {t("newChat")}
          </Button>
        )}
      </div>
      {/* Search + Filter */}
      <div className="space-y-2 border-b border-border p-3">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={handleSearchChange}
              placeholder={t("searchPlaceholder")}
              className="wa-header rounded-lg border-transparent pl-9 text-sm text-foreground placeholder-muted-foreground focus:border-[#00a884]/50"
            />
          </div>
          <PageGuide module="inbox" compact />
        </div>
        <SearchNote note={searchNote} />

        <div className="flex flex-wrap items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center justify-center h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground rounded-md hover:bg-muted">
                {activeFilter?.label ?? t("filterAll")}
                <ChevronDown className="h-3 w-3" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="border-border bg-popover"
            >
              {FILTER_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => setFilter(opt.value)}
                  className={cn(
                    "text-sm",
                    filter === opt.value
                      ? "text-primary"
                      : "text-popover-foreground"
                  )}
                >
                  {opt.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {tags.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                className={cn(
                  "inline-flex items-center justify-center h-7 gap-1 px-2 text-xs rounded-md hover:bg-muted",
                  selectedTagIds.length > 0
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t("tags")}
                {selectedTagIds.length > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                    {selectedTagIds.length}
                  </span>
                )}
                <ChevronDown className="h-3 w-3" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="max-h-64 w-56 border-border bg-popover"
              >
                {tags.map((t) => (
                  <DropdownMenuCheckboxItem
                    key={t.id}
                    checked={selectedTagIds.includes(t.id)}
                    onCheckedChange={() => toggleTag(t.id)}
                    className="text-sm text-popover-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      <span className="truncate">{t.name}</span>
                    </span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {companies.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                className={cn(
                  "inline-flex max-w-40 items-center justify-center h-7 gap-1 px-2 text-xs rounded-md hover:bg-muted",
                  selectedCompany
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="truncate">{selectedCompany ?? t("company")}</span>
                <ChevronDown className="h-3 w-3 shrink-0" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="max-h-64 w-56 border-border bg-popover"
              >
                <DropdownMenuItem
                  onClick={() => setSelectedCompany(null)}
                  className={cn(
                    "text-sm",
                    selectedCompany === null
                      ? "text-primary"
                      : "text-popover-foreground"
                  )}
                >
                  {t("allCompanies")}
                </DropdownMenuItem>
                {companies.map((co) => (
                  <DropdownMenuItem
                    key={co}
                    onClick={() => setSelectedCompany(co)}
                    className={cn(
                      "text-sm",
                      selectedCompany === co
                        ? "text-primary"
                        : "text-popover-foreground"
                    )}
                  >
                    <span className="truncate">{co}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {hasContactFilters && (
          <div className="flex flex-wrap items-center gap-1">
            {selectedTagIds.map((id) => {
              const tag = tagsById.get(id);
              return (
                <button
                  key={id}
                  onClick={() => toggleTag(id)}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-foreground hover:bg-muted/70"
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: tag?.color ?? "var(--muted-foreground)" }}
                  />
                  <span className="max-w-24 truncate">{tag?.name ?? t("tags")}</span>
                  <X className="h-3 w-3" />
                </button>
              );
            })}
            {selectedCompany && (
              <button
                onClick={() => setSelectedCompany(null)}
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-foreground hover:bg-muted/70"
              >
                <span className="max-w-24 truncate">{selectedCompany}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            <button
              onClick={clearContactFilters}
              className="px-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {t("clearAll")}
            </button>
          </div>
        )}
      </div>

      {/* Conversation Items.
          `min-h-0` is load-bearing: a flex child defaults to
          min-height:auto, so without it this ScrollArea grows to fit
          every conversation instead of shrinking to the remaining
          space — the list then overflows and gets clipped by the
          parent's overflow-hidden with no scrollbar (issue #229). */}
      <ScrollArea className="min-h-0 flex-1">
        {filtered.length === 0 && settled && !failed ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm text-muted-foreground">{t("noConversations")}</p>
          </div>
        ) : (
          <div className="flex flex-col">
            {failed && failedAtTop && loadFailed}
            {visibleConversations.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                isActive={conv.id === activeConversationId}
                onSelect={handleSelect}
                t={t}
                ownerName={
                  names.get(conv.contact?.assigned_caller_id ?? conv.assigned_agent_id ?? "") || null
                }
              />
            ))}
            {failed && !failedAtTop && !hasMoreRows && loadFailed}
            {(hasMoreRows || (!failed && !settled)) && (
              // A new key after each page: the observer looks again, also
              // when the page added nothing to see.
              <div
                key={`${current ? current.pages : "-"}:${visibleConversations.length}`}
                role="status"
                aria-label={t("loading")}
                className="relative flex items-center justify-center py-4"
              >
                {/* Reaches far up, so the next chats load well before the
                    end — also when a banner pushes the end off the screen. */}
                <div ref={sentinelRef} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[800px]" />
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  onSelect: (conversation: Conversation) => void;
  t: ReturnType<typeof useTranslations>;
  /** The lead's caller (or the chat's assignee). */
  ownerName?: string | null;
}

const ConversationItem = memo(function ConversationItem({
  conversation,
  isActive,
  onSelect,
  t,
  ownerName,
}: ConversationItemProps) {
  const tOptOut = useTranslations("Inbox.optOut");
  const contact = conversation.contact;
  const displayName = contact?.name || contact?.phone || t("unknown");
  const initials = displayName.charAt(0).toUpperCase();

  const handleClick = useCallback(() => {
    onSelect(conversation);
  }, [onSelect, conversation]);

  const timeAgo = conversation.last_message_at
    ? formatDistanceToNow(new Date(conversation.last_message_at), {
        addSuffix: false,
      })
    : "";

  const unsubscribed = isContactUnsubscribed(contact);
  const checkOptOut = !unsubscribed && Boolean(contact?.tags?.some((tag) => tag?.name?.trim().toLowerCase() === OPT_OUT_REVIEW_TAG));

  return (
    <button
      onClick={handleClick}
      className={cn(
        "wa-row flex w-full items-center gap-3 border-b border-border/50 px-3 py-2.5 text-left transition-colors",
        isActive && "wa-row-active",
        unsubscribed && "bg-red-500/5 hover:bg-red-500/10"
      )}
    >
      {/* Avatar */}
      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-muted text-base font-medium text-foreground">
        {contact?.avatar_url ? (
          <img
            src={contact.avatar_url}
            alt={displayName}
            className="h-12 w-12 rounded-full object-cover"
          />
        ) : (
          initials
        )}
        {unsubscribed && (
          <div className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white" title="Unsubscribed">
            <Ban className="h-2.5 w-2.5" />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-[15px] text-foreground">
              {displayName}
            </span>
            {unsubscribed && (
              <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9px] font-semibold bg-red-500/20 text-red-400 border border-red-500/30">
                Stop
              </span>
            )}
            {checkOptOut && (
              <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-semibold text-amber-600 dark:text-amber-400">
                {tOptOut("check")}
              </span>
            )}
          </div>
          <span className={cn("shrink-0 text-[11px]", conversation.unread_count > 0 ? "wa-time-unread font-medium" : "text-muted-foreground")}>{timeAgo}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className="truncate text-[13px] text-muted-foreground">
            {conversation.last_message_text || t("noMessagesYet")}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {ownerName && (
              <span
                className="max-w-[88px] truncate rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
                title={`Lead of ${ownerName}`}
              >
                {ownerName.split(" ")[0]}
              </span>
            )}
            {conversation.unread_count > 0 && (
              <span className="wa-unread flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold">
                {conversation.unread_count}
              </span>
            )}
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                STATUS_COLORS[conversation.status]
              )}
              title={conversation.status}
            />
          </div>
        </div>
      </div>
    </button>
  );
});
