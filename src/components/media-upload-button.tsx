'use client';

// "Upload image / video / document" next to a field that takes a media
// link: checks the file against WhatsApp's rules, uploads it to the
// account's chat-media folder and hands back its public link.

import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { MEDIA_MAX_BYTES_BY_KIND, uploadAccountMedia } from '@/lib/storage/upload-media';
import { MEDIA_HEADER_SPECS, type MediaHeaderKind } from '@/lib/whatsapp/media-header-types';

const TEXT = {
  image: { button: 'uploadImage', hint: 'uploadHint', wrongType: 'toastInvalidImage' },
  video: { button: 'uploadVideo', hint: 'uploadHintVideo', wrongType: 'toastInvalidVideo' },
  document: { button: 'uploadDocument', hint: 'uploadHintDocument', wrongType: 'toastInvalidDocument' },
} as const;

/** Give it a `key` when the field it fills can change (another card, another type). */
export function MediaUploadButton({
  kind,
  onUploaded,
  onBusyChange,
}: {
  kind: MediaHeaderKind;
  onUploaded: (url: string, fileName: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const t = useTranslations('Settings.templates');
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  // The newest callback, so text typed during the upload is not undone;
  // none once the field is gone, so the link never lands in another one.
  const latest = useRef<typeof onUploaded | null>(null);
  useEffect(() => {
    latest.current = onUploaded;
    return () => {
      latest.current = null;
    };
  });

  async function upload(file: File) {
    if (!MEDIA_HEADER_SPECS[kind].mimeTypes.includes(file.type)) {
      toast.error(t(TEXT[kind].wrongType));
      return;
    }
    const max = MEDIA_MAX_BYTES_BY_KIND[kind];
    if (file.size > max) {
      toast.error(t('toastMediaTooLarge', { size: (file.size / 1024 / 1024).toFixed(1), max: Math.round(max / 1024 / 1024) }));
      return;
    }
    setBusy(true);
    onBusyChange?.(true);
    try {
      const { publicUrl } = await uploadAccountMedia('chat-media', file);
      if (latest.current) {
        latest.current(publicUrl, file.name);
        toast.success(t('toastUploadSuccess'));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('toastUploadFailed'));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <input
        ref={input}
        type="file"
        accept={MEDIA_HEADER_SPECS[kind].mimeTypes.join(',')}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = ''; // the same file can be picked again
        }}
      />
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        {t(TEXT[kind].button)}
      </Button>
      <span className="text-xs text-muted-foreground">{t(TEXT[kind].hint)}</span>
    </div>
  );
}
