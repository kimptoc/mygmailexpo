import { ALL_MAIL_ID, getEmailsAction, getSelectionAction } from './folder-actions';

describe('getSelectionAction', () => {
  it('returns "archive" for INBOX', () => {
    expect(getSelectionAction('INBOX')).toBe('archive');
  });

  it('returns "remove-label" for a user label id', () => {
    expect(getSelectionAction('Label_123')).toBe('remove-label');
    expect(getSelectionAction('Label_abc')).toBe('remove-label');
  });

  it('returns "none" for Gmail system pseudo-labels', () => {
    for (const id of ['TRASH', 'SENT', 'DRAFTS', 'SPAM', 'STARRED', 'IMPORTANT', 'UNREAD']) {
      expect(getSelectionAction(id)).toBe('none');
    }
  });

  it('returns "none" for CATEGORY_* labels', () => {
    expect(getSelectionAction('CATEGORY_PROMOTIONS')).toBe('none');
    expect(getSelectionAction('CATEGORY_SOCIAL')).toBe('none');
    expect(getSelectionAction('CATEGORY_UPDATES')).toBe('none');
    expect(getSelectionAction('CATEGORY_FORUMS')).toBe('none');
    expect(getSelectionAction('CATEGORY_PERSONAL')).toBe('none');
  });
});

describe('getEmailsAction', () => {
  const inInbox = { labelIds: ['INBOX', 'Label_1'] };
  const archived = { labelIds: ['Label_1'] };

  it('follows the folder when there is one', () => {
    expect(getEmailsAction('INBOX', [archived])).toBe('archive');
    expect(getEmailsAction('Label_1', [inInbox])).toBe('remove-label');
  });

  it('offers Archive in all mail only when an email is in the inbox', () => {
    expect(getEmailsAction(ALL_MAIL_ID, [archived, inInbox])).toBe('archive');
    expect(getEmailsAction(ALL_MAIL_ID, [archived])).toBe('none');
    expect(getEmailsAction(ALL_MAIL_ID, [])).toBe('none');
  });
});
