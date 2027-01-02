"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MediaUploadButton } from "@/components/media-upload-button";
import { useAuth } from "@/hooks/use-auth";
import { cleanTemplateValue } from "@/lib/broadcast-text";
import { blankLabel, fillChoices, guessFill, rememberTemplateUse, templateUses, type Fill, type FillFacts } from "@/lib/inbox/template-fill";
import type { MessageTemplate } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  ChevronRight,
  FileText,
  LayoutTemplate,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import {
  extractTemplateVariables,
  extractVariableIndices,
} from "@/lib/whatsapp/template-validators";
import { useTranslations } from "next-intl";

export interface TemplateSendValues {
  body: string[];
  headerText?: string;
  /** The image, video or file of a template with a media header. */
  headerMediaUrl?: string;
  buttonParams?: Record<number, string>;
}

interface TemplatePickerProps {
  /** Who gets it: the blanks are filled with what we know about them. */
  contactId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (template: MessageTemplate, values: TemplateSendValues) => void;
}

function renderBodyPreview(body: string, params: string[]): string {
  const keys = extractTemplateVariables(body);
  return body.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (match, key: string) => {
    const value = params[keys.indexOf(key)];
    return value && value.trim().length > 0 ? cleanTemplateValue(value) : match;
  });
}

const MEDIA_KINDS = ["image", "video", "document"] as const;
type MediaKind = (typeof MEDIA_KINDS)[number];
const mediaKind = (t: MessageTemplate | null): MediaKind | null =>
  MEDIA_KINDS.find((k) => k === t?.header_type) ?? null;

interface UrlButtonSlot {
  index: number;
  text: string;
  url: string;
}

/**
 * Templates may need values for: body variables, a text-header
 * variable, and per-URL-button suffixes. Collect them all so the
 * send-message path doesn't 400 on missing parameters.
 */
function collectVariableSlots(template: MessageTemplate): {
  bodyVars: string[];
  headerVar: string | null;
  urlButtonSlots: UrlButtonSlot[];
} {
  // Positional ({{1}}) or named ({{customer_name}}) — see
  // extractTemplateVariables. Missing a named variable here means the
  // send goes out with no parameters and Meta rejects it (#132000).
  const bodyVars = extractTemplateVariables(template.body_text);
  const headerVar =
    template.header_type === "text" && template.header_content
      ? (extractTemplateVariables(template.header_content)[0] ?? null)
      : null;
  const urlButtonSlots: UrlButtonSlot[] = [];
  (template.buttons ?? []).forEach((b, i) => {
    if (b.type === "URL" && extractVariableIndices(b.url).length > 0) {
      urlButtonSlots.push({ index: i, text: b.text, url: b.url });
    }
  });
  return { bodyVars, headerVar, urlButtonSlots };
}

/** A blank's text and whether we wrote it ourselves. */
interface Blank {
  value: string;
  fill: Fill | null;
}
const guessAll = (template: MessageTemplate, facts: FillFacts | null): Blank[] =>
  extractTemplateVariables(template.body_text).map((key) => {
    const fill = facts ? guessFill(template.body_text, key, facts) : null;
    return { value: fill?.value ?? "", fill };
  });

export function TemplatePicker({
  contactId,
  open,
  onOpenChange,
  onSelect,
}: TemplatePickerProps) {
  const t = useTranslations("Inbox.templatePicker");

  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<MessageTemplate | null>(null);
  // null until something is typed: what we fill in follows the facts.
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const { accountId } = useAuth();
  const [about, setAbout] = useState<{ contactId: string; facts: FillFacts | null } | null>(null);
  const [last, setLast] = useState<{ id: string; media: string | null; texts: Record<string, string> } | null>(null);
  const [pickedMedia, setPickedMedia] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [headerTyped, setHeaderText] = useState<string | null>(null);
  const [buttonParams, setButtonParams] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (!cancelled) {
          setTemplates([]);
          setLoading(false);
        }
        return;
      }

      // Scope by RLS (message_templates_select → is_account_member), NOT by
      // user_id. Templates are account-owned, so filtering on the caller's
      // user_id hid templates that a teammate created — leaving them unable
      // to send approved templates in a shared account.
      const { data, error } = await supabase
        .from("message_templates")
        .select("*")
        .eq("status", "APPROVED")
        .order("created_at", { ascending: false });

      if (cancelled) return;
      if (error) {
        console.error("Failed to fetch templates:", error);
        setTemplates([]);
      } else {
        setTemplates((data as MessageTemplate[]) ?? []);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  // What we know about this person. Without it the window works as before.
  useEffect(() => {
    if (!open || !contactId) return;
    let cancelled = false;
    void fetch(`/api/conversations/template-fill?contact=${contactId}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d: { facts?: FillFacts } | null) => {
        if (!cancelled) setAbout({ contactId, facts: d?.facts ?? null });
      });
    return () => {
      cancelled = true;
    };
  }, [open, contactId]);

  // The file and texts of the last broadcast with the chosen template.
  const selectedId = selected?.id;
  const selectedName = selected?.name;
  useEffect(() => {
    if (!selectedId || !selectedName) return;
    let cancelled = false;
    void fetch(`/api/conversations/template-fill?template=${encodeURIComponent(selectedName)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d: { media: string | null; texts: Record<string, string> } | null) => {
        if (!cancelled) setLast({ id: selectedId, media: d?.media ?? null, texts: d?.texts ?? {} });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedName]);

  const facts = about && about.contactId === contactId ? about.facts : null;
  const blanks = useMemo(() => {
    const guessed = selected ? guessAll(selected, facts) : [];
    return guessed.map((b, i) => (typed[i] === undefined ? b : { value: typed[i], fill: null }));
  }, [selected, facts, typed]);
  const params = blanks.map((b) => b.value);
  const headerVar = selected?.header_type === "text" ? extractTemplateVariables(selected.header_content ?? "")[0] : undefined;
  const headerText =
    headerTyped ?? (headerVar && facts ? (guessFill(selected!.header_content ?? "", headerVar, facts)?.value ?? "") : "");
  const choices = useMemo(() => (facts ? fillChoices(facts) : []), [facts]);
  const kind = mediaKind(selected);
  const before = last && last.id === selected?.id ? last : null;
  const usedMedia = selected && accountId ? templateUses(accountId)[selected.id]?.media : undefined;
  // Newest first: chosen now, used here before, last broadcast, the template's own.
  const media = kind ? (pickedMedia ?? usedMedia ?? before?.media ?? (before ? selected?.header_media_url : null) ?? "") : "";

  // Used lately first; the search looks at the name and the text.
  const listed = useMemo(() => {
    const uses = open && accountId ? templateUses(accountId) : {};
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return templates
      .filter((x) => words.every((w) => `${x.name} ${x.name.replace(/_/g, " ")} ${x.body_text}`.toLowerCase().includes(w)))
      .sort((a, b) => (uses[b.id]?.at ?? 0) - (uses[a.id]?.at ?? 0));
  }, [templates, search, open, accountId]);

  const kindLabel = (f: Fill) => (f.kind === "custom" ? f.field! : t(`fill.${f.kind}`));

  function resetSelection() {
    setSelected(null);
    setTyped({});
    setPickedMedia(null);
    setUploading(false);
    setHeaderText(null);
    setButtonParams({});
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      resetSelection();
      setSearch("");
    }
    onOpenChange(next);
  }

  function pickTemplate(template: MessageTemplate) {
    setSelected(template);
    setTyped({});
    setPickedMedia(null);
    setHeaderText(null);
    setButtonParams({});
  }

  function confirm() {
    if (!selected) return;
    const values: TemplateSendValues = { body: params.map((p) => cleanTemplateValue(p.trim())) };
    if (media) values.headerMediaUrl = media;
    if (accountId) rememberTemplateUse(accountId, selected.id, media || undefined);
    if (headerText.trim()) values.headerText = headerText.trim();
    if (Object.keys(buttonParams).length > 0) {
      values.buttonParams = Object.fromEntries(
        Object.entries(buttonParams).map(([k, v]) => [Number(k), v.trim()]),
      );
    }
    onSelect(selected, values);
    handleOpenChange(false);
  }

  const slots = useMemo(
    () => (selected ? collectVariableSlots(selected) : null),
    [selected],
  );
  const canConfirm =
    !!selected &&
    !!slots &&
    (!kind || (!!media && !uploading)) &&
    slots.bodyVars.every((_, i) => (params[i] ?? "").trim().length > 0) &&
    (slots.headerVar === null || headerText.trim().length > 0) &&
    slots.urlButtonSlots.every(
      (s) => (buttonParams[s.index] ?? "").trim().length > 0,
    );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="border-border bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-popover-foreground">
            <LayoutTemplate className="h-4 w-4 text-primary" />
            {selected ? selected.name : t("sendTemplate")}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {selected
              ? t("checkAndSend")
              : t("pickTemplate")}
          </DialogDescription>
        </DialogHeader>

        {!selected ? (
          <div className="max-h-[60dvh] space-y-2 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : templates.length === 0 ? (
              <div className="rounded-md border border-border bg-background/50 p-6 text-center">
                <p className="text-sm text-popover-foreground">{t("noApprovedTemplates")}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("noApprovedTemplatesHint")}
                </p>
              </div>
            ) : (
              <>
              {templates.length > 5 && (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t("searchTemplates")}
                    aria-label={t("searchTemplates")}
                    className="border-border bg-muted pl-9 text-foreground"
                  />
                </div>
              )}
              {listed.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">{t("noneFound")}</p>
              )}
              {listed.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pickTemplate(t)}
                  className="w-full rounded-md border border-border bg-background/50 p-3 text-left transition-colors hover:border-primary/40 hover:bg-popover"
                >
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-popover-foreground">
                          {t.name}
                        </p>
                        <Badge className="border border-primary/30 bg-primary/20 text-[10px] text-primary">
                          {t.category}
                        </Badge>
                        {t.language && (
                          <span className="text-[10px] uppercase text-muted-foreground">
                            {t.language}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {t.body_text}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                  </div>
                </button>
              ))}
              </>
            )}
          </div>
        ) : (
          <div className="max-h-[65dvh] space-y-4 overflow-y-auto pr-1">
            {/* As the customer sees it */}
            <div className="rounded-lg bg-[#efeae2] p-3 dark:bg-[#0b141a]">
              <p className="sr-only">{t("preview")}</p>
              <div className="ml-auto w-fit max-w-[90%] overflow-hidden rounded-lg bg-[#d9fdd3] p-1.5 text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
                {kind && media ? (
                  kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={media} alt={t("mediaAlt")} className="max-h-52 w-full rounded-md object-cover" />
                  ) : kind === "video" ? (
                    <video src={media} controls muted className="max-h-52 w-full rounded-md" />
                  ) : (
                    <a href={media} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md bg-black/5 px-3 py-2.5 text-xs underline dark:bg-white/10">
                      <FileText className="h-4 w-4 shrink-0" aria-hidden /> {t("openFile")}
                    </a>
                  )
                ) : null}
                {slots?.headerVar !== null || selected.header_type === "text" ? (
                  <p className="px-1.5 pt-1 text-sm font-semibold">
                    {(selected.header_content ?? "").replace(/\{\{[A-Za-z0-9_]+\}\}/, (m) => headerText.trim() || m)}
                  </p>
                ) : null}
                <p className="whitespace-pre-wrap break-words px-1.5 py-1 text-sm">
                  {renderBodyPreview(selected.body_text, params)}
                </p>
                {selected.footer_text && (
                  <p className="px-1.5 pb-1 text-xs opacity-60">{selected.footer_text}</p>
                )}
                {(selected.buttons ?? []).map((b, i) => (
                  <p key={i} className="border-t border-black/10 py-1.5 text-center text-sm font-medium text-[#027eb5] dark:border-white/10 dark:text-[#53bdeb]">
                    {b.text}
                  </p>
                ))}
              </div>
            </div>

            {kind && (
              <div className="space-y-2 rounded-lg border border-border bg-background/50 p-3">
                <p className="text-sm font-medium text-popover-foreground">{t(`needs.${kind}`)}</p>
                <MediaUploadButton key={selected.id} kind={kind} onUploaded={setPickedMedia} onBusyChange={setUploading} />
                {!uploading && (
                  <p className={`text-xs ${media || !before ? "text-muted-foreground" : "font-medium text-amber-600 dark:text-amber-400"}`}>
                    {!before && !media ? t("loadingMedia") : !media ? t("mediaMissing") : pickedMedia ? t("mediaReady") : t("mediaReused")}
                  </p>
                )}
              </div>
            )}
            {slots?.headerVar && (
              <div className="space-y-1">
                <Label className="text-xs text-popover-foreground">
                  {t("headerVarLabel", { var: `{{${slots.headerVar}}}` })}
                </Label>
                <Input
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  placeholder={t("headerValuePlaceholder")}
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground"
                />
              </div>
            )}
            {slots?.bodyVars.map((v, i) => {
              const { value, fill } = blanks[i] ?? { value: "", fill: null };
              const label = blankLabel(selected.body_text, v);
              const set = (text: string) => setTyped((prev) => ({ ...prev, [i]: text }));
              const lastText = before?.texts[v];
              return (
                <div key={v} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`tpl-${v}`} className="min-w-0 truncate text-xs text-popover-foreground">
                      {fill ? kindLabel(fill) : label ? `${label} …` : t("blank", { n: i + 1 })}
                    </Label>
                    {fill && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                        <Sparkles className="h-3 w-3" aria-hidden /> {t("autoFilled")}
                      </span>
                    )}
                  </div>
                  <Textarea
                    id={`tpl-${v}`}
                    rows={1}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                    placeholder={t("writeHere")}
                    className="min-h-9 border-border bg-muted text-foreground placeholder:text-muted-foreground"
                  />
                  {!value.trim() && (choices.length > 0 || lastText) && (
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("tapToFill")}>
                      {lastText && (
                        <button type="button" onClick={() => set(lastText)} title={lastText} className="max-w-full truncate rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs text-primary hover:bg-primary/20">
                          {t("lastText", { text: lastText.length > 40 ? `${lastText.slice(0, 40)}…` : lastText })}
                        </button>
                      )}
                      {choices.map((c) => (
                        <button key={`${c.kind}${c.field ?? ""}`} type="button" onClick={() => set(c.value)} title={c.value} className="rounded-full border border-border bg-background px-2.5 py-1 text-xs text-popover-foreground hover:border-primary/40">
                          {kindLabel(c)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {slots?.urlButtonSlots.map((slot) => (
              <div key={slot.index} className="space-y-1">
                <Label className="text-xs text-popover-foreground">
                  {t("urlButtonVarLabel", { text: slot.text, var: "{{1}}" })}
                </Label>
                <Input
                  value={buttonParams[slot.index] ?? ""}
                  onChange={(e) =>
                    setButtonParams((prev) => ({
                      ...prev,
                      [slot.index]: e.target.value,
                    }))
                  }
                  placeholder={t("urlSuffixValuePlaceholder")}
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground"
                />
                <p className="text-[10px] text-muted-foreground break-all">
                  {t("finalUrl", { url: slot.url.replace(/\{\{1\}\}/g, buttonParams[slot.index] || "{{1}}") })}
                </p>
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="gap-2">
          {selected ? (
            <>
              <Button
                variant="outline"
                onClick={resetSelection}
                className="border-border text-popover-foreground hover:bg-muted"
              >
                <ArrowLeft className="h-4 w-4" />
                {t("back")}
              </Button>
              <Button
                disabled={!canConfirm}
                onClick={confirm}
                className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {t("send")}
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="border-border text-popover-foreground hover:bg-muted"
            >
              {t("cancel")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
