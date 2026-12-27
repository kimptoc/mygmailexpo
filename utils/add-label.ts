import type { Email } from '@/types/gmail';
import type { GmailLabel } from '@/types/folder';

// Gmail rejects adding SENT, DRAFT and CHAT, and adding TRASH or SPAM moves the
// email. UNREAD is a read state rather than a label to file under.
const NOT_ADDABLE_LABEL_IDS = new Set(['SENT', 'DRAFT', 'CHAT', 'TRASH', 'SPAM', 'UNREAD']);

export function canAddLabel(label: Pick<GmailLabel, 'id'>): boolean {
  return !NOT_ADDABLE_LABEL_IDS.has(label.id);
}

/** Ids from `ids` that don't have the label yet, so Undo leaves the others alone. */
export function getIdsWithoutLabel(
  emails: Pick<Email, 'id' | 'labelIds'>[],
  ids: string[],
  labelId: string
): string[] {
  const alreadyLabelled = new Set(
    emails.filter(email => email.labelIds.includes(labelId)).map(email => email.id)
  );
  return ids.filter(id => !alreadyLabelled.has(id));
}

export function withLabel<T extends Pick<Email, 'labelIds'>>(email: T, labelId: string): T {
  if (email.labelIds.includes(labelId)) return email;
  return { ...email, labelIds: [...email.labelIds, labelId] };
}

export function withoutLabel<T extends Pick<Email, 'labelIds'>>(email: T, labelId: string): T {
  return { ...email, labelIds: email.labelIds.filter(id => id !== labelId) };
}
