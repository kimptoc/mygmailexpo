import type { EmailAttachment, GmailMessagePart, GmailMessagePayload } from '@/types/gmail';

// Embedded pictures are referenced from the HTML as cid:<Content-ID>, which may
// be percent-encoded.
function getEmbeddedContentIds(htmlBody: string): Set<string> {
  const ids = new Set<string>();
  for (const [, id] of htmlBody.matchAll(/\bcid:([^"'\s<>)]+)/gi)) {
    const unescaped = id.replace(/&amp;/gi, '&');
    ids.add(unescaped);
    try {
      ids.add(decodeURIComponent(unescaped));
    } catch {
      // Not percent-encoded after all: the raw id is already in the set.
    }
  }
  return ids;
}

function getContentId(part: GmailMessagePart): string | undefined {
  const header = part.headers?.find(h => h.name.toLowerCase() === 'content-id');
  return header?.value.trim().replace(/^<|>$/g, '');
}

// Lists the files attached to a message, leaving out pictures that its HTML body
// embeds. An attached email counts as one file: its own attachments aren't listed.
export function getAttachments(payload: GmailMessagePayload, htmlBody = ''): EmailAttachment[] {
  const embeddedIds = getEmbeddedContentIds(htmlBody);
  const attachments: EmailAttachment[] = [];

  const visit = (part: GmailMessagePart) => {
    if (part.filename) {
      const contentId = getContentId(part);
      if (!contentId || !embeddedIds.has(contentId)) {
        attachments.push({ filename: part.filename, size: part.body?.size });
      }
      return;
    }
    if (part.mimeType !== 'message/rfc822') part.parts?.forEach(visit);
  };

  // The payload is itself a part, and is the file when a message has no other content.
  visit(payload as GmailMessagePart);
  return attachments;
}

export function formatFileSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  // 1023.5 and up would round to 1024 of the smaller unit.
  while (value >= 1023.5 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const rounded = unit >= 2 && value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return `${rounded} ${units[unit]}`;
}
