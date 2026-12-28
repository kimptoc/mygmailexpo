import type { Email } from '@/types/gmail';
import type { GmailLabel } from '@/types/folder';

export const UNREAD_LABEL_ID = 'UNREAD';
export const STARRED_LABEL_ID = 'STARRED';

// Gmail rejects adding SENT, DRAFT and CHAT, and adding TRASH or SPAM moves the
// email. UNREAD is a read state rather than a label to file under.
const NOT_ADDABLE_LABEL_IDS = new Set(['SENT', 'DRAFT', 'CHAT', 'TRASH', 'SPAM', UNREAD_LABEL_ID]);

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

/** Ids from `ids` that have the label now, so Undo only restores those. */
export function getIdsWithLabel(
  emails: Pick<Email, 'id' | 'labelIds'>[],
  ids: string[],
  labelId: string
): string[] {
  const withoutIt = new Set(getIdsWithoutLabel(emails, ids, labelId));
  return ids.filter(id => !withoutIt.has(id));
}

/** Whether a label is on all of the emails or only some. Labels on none are left out. */
export type LabelStates = Record<string, 'all' | 'some'>;

export function getLabelStates(emails: Pick<Email, 'labelIds'>[]): LabelStates {
  const states: LabelStates = {};
  for (const labelId of new Set(emails.flatMap(email => email.labelIds))) {
    states[labelId] = emails.every(email => email.labelIds.includes(labelId)) ? 'all' : 'some';
  }
  return states;
}

type Labelled = Pick<Email, 'labelIds'> & Partial<Pick<Email, 'isUnread'>>;

export function withLabel<T extends Labelled>(email: T, labelId: string): T {
  if (email.labelIds.includes(labelId)) return email;
  return setLabelIds(email, [...email.labelIds, labelId]);
}

export function withoutLabel<T extends Labelled>(email: T, labelId: string): T {
  return setLabelIds(email, email.labelIds.filter(id => id !== labelId));
}

function setLabelIds<T extends Labelled>(email: T, labelIds: string[]): T {
  return { ...email, labelIds, isUnread: labelIds.includes(UNREAD_LABEL_ID) };
}

export function isStarred(email: Pick<Email, 'labelIds'>): boolean {
  return email.labelIds.includes(STARRED_LABEL_ID);
}

/** Read state, inbox, categories and the star are shown in other ways, or not at all. */
export function isChipLabel(labelId: string): boolean {
  return (
    ![UNREAD_LABEL_ID, STARRED_LABEL_ID, 'INBOX'].includes(labelId) &&
    !labelId.startsWith('CATEGORY_')
  );
}

export function labelChangedMessage(labelId: string, added: boolean, count: number): string {
  if (labelId === STARRED_LABEL_ID) return `${count} email(s) ${added ? 'starred' : 'unstarred'}`;
  if (labelId === UNREAD_LABEL_ID) return `${count} email(s) marked as ${added ? 'unread' : 'read'}`;
  if (labelId === 'INBOX' && !added) return `${count} email(s) archived`;
  return added ? `Label added to ${count} email(s)` : `Label removed from ${count} email(s)`;
}

export function labelUnchangedMessage(labelId: string, added: boolean, count: number): string {
  if (labelId === STARRED_LABEL_ID) return `${count} email(s) already ${added ? 'starred' : 'unstarred'}`;
  if (labelId === UNREAD_LABEL_ID) return `${count} email(s) already ${added ? 'unread' : 'read'}`;
  if (labelId === 'INBOX' && !added) return `${count} email(s) already archived`;
  return `${count} email(s) already ${added ? 'had' : 'did not have'} this label`;
}
