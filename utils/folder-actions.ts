export type SelectionAction = 'archive' | 'remove-label' | 'none';

/** Stands for every folder at once, as in search results. It isn't a Gmail label. */
export const ALL_MAIL_ID = 'ALL';

const SYSTEM_LABEL_IDS = new Set([
  'TRASH',
  'SENT',
  'DRAFTS',
  'SPAM',
  'STARRED',
  'IMPORTANT',
  'UNREAD',
]);

export function getSelectionAction(folderId: string): SelectionAction {
  if (folderId === 'INBOX') return 'archive';
  if (folderId.startsWith('CATEGORY_')) return 'none';
  if (SYSTEM_LABEL_IDS.has(folderId)) return 'none';
  return 'remove-label';
}

/** Like getSelectionAction, but in all mail it depends on the emails, as there is no folder to remove. */
export function getEmailsAction(folderId: string, emails: { labelIds: string[] }[]): SelectionAction {
  if (folderId !== ALL_MAIL_ID) return getSelectionAction(folderId);
  return emails.some(email => email.labelIds.includes('INBOX')) ? 'archive' : 'none';
}
