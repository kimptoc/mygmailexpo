import {
  canAddLabel,
  getIdsWithLabel,
  getIdsWithoutLabel,
  getLabelStates,
  isChipLabel,
  isStarred,
  labelChangedMessage,
  labelUnchangedMessage,
  withLabel,
  withoutLabel,
} from './add-label';

describe('canAddLabel', () => {
  it('allows user labels and system labels that leave the email in place', () => {
    for (const id of ['Label_1', 'INBOX', 'STARRED', 'IMPORTANT']) {
      expect(canAddLabel({ id })).toBe(true);
    }
  });

  it('rejects labels Gmail refuses, that move the email, or that are a read state', () => {
    for (const id of ['SENT', 'DRAFT', 'CHAT', 'TRASH', 'SPAM', 'UNREAD']) {
      expect(canAddLabel({ id })).toBe(false);
    }
  });
});

describe('getIdsWithoutLabel', () => {
  const emails = [
    { id: 'a', labelIds: ['INBOX'] },
    { id: 'b', labelIds: ['INBOX', 'Label_1'] },
    { id: 'c', labelIds: [] },
  ];

  it('leaves out emails that already have the label', () => {
    expect(getIdsWithoutLabel(emails, ['a', 'b'], 'Label_1')).toEqual(['a']);
  });

  it('returns nothing when every email already has the label', () => {
    expect(getIdsWithoutLabel(emails, ['b'], 'Label_1')).toEqual([]);
  });
});

describe('withLabel and withoutLabel', () => {
  it('adds a label without removing the others or changing the original', () => {
    const email = { id: 'a', labelIds: ['INBOX'] };
    expect(withLabel(email, 'Label_1').labelIds).toEqual(['INBOX', 'Label_1']);
    expect(email.labelIds).toEqual(['INBOX']);
  });

  it('does not add a label twice', () => {
    expect(withLabel({ labelIds: ['Label_1'] }, 'Label_1').labelIds).toEqual(['Label_1']);
  });

  it('removes only the given label', () => {
    expect(withoutLabel({ labelIds: ['INBOX', 'Label_1'] }, 'Label_1').labelIds).toEqual(['INBOX']);
  });
});

describe('getIdsWithLabel', () => {
  it('keeps only the requested emails that have the label', () => {
    const emails = [
      { id: 'a', labelIds: ['STARRED'] },
      { id: 'b', labelIds: [] },
      { id: 'c', labelIds: ['STARRED'] },
    ];
    expect(getIdsWithLabel(emails, ['a', 'b'], 'STARRED')).toEqual(['a']);
  });
});

describe('getLabelStates', () => {
  it('tells labels on every email from labels on only some', () => {
    const emails = [{ labelIds: ['INBOX', 'Label_1'] }, { labelIds: ['INBOX'] }];
    expect(getLabelStates(emails)).toEqual({ INBOX: 'all', Label_1: 'some' });
  });

  it('is empty without emails or labels', () => {
    expect(getLabelStates([])).toEqual({});
    expect(getLabelStates([{ labelIds: [] }])).toEqual({});
  });
});

describe('read state', () => {
  it('follows the UNREAD label', () => {
    const read = { labelIds: ['INBOX'], isUnread: false };
    const unread = withLabel(read, 'UNREAD');
    expect(unread).toEqual({ labelIds: ['INBOX', 'UNREAD'], isUnread: true });
    expect(withoutLabel(unread, 'UNREAD')).toEqual(read);
  });

  it('is kept when another label changes', () => {
    const unread = { labelIds: ['UNREAD'], isUnread: true };
    expect(withLabel(unread, 'STARRED').isUnread).toBe(true);
    expect(withoutLabel(unread, 'STARRED').isUnread).toBe(true);
  });
});

describe('isStarred and isChipLabel', () => {
  it('shows the star instead of a chip', () => {
    expect(isStarred({ labelIds: ['STARRED'] })).toBe(true);
    expect(isStarred({ labelIds: ['INBOX'] })).toBe(false);
    expect(isChipLabel('STARRED')).toBe(false);
  });

  it('shows chips only for labels worth naming', () => {
    expect(['UNREAD', 'INBOX', 'CATEGORY_UPDATES', 'IMPORTANT', 'Label_1'].filter(isChipLabel)).toEqual([
      'IMPORTANT',
      'Label_1',
    ]);
  });
});

describe('label messages', () => {
  it('describes stars, read state and other labels', () => {
    expect(labelChangedMessage('STARRED', true, 2)).toBe('2 email(s) starred');
    expect(labelChangedMessage('STARRED', false, 2)).toBe('2 email(s) unstarred');
    expect(labelChangedMessage('UNREAD', true, 1)).toBe('1 email(s) marked as unread');
    expect(labelChangedMessage('Label_1', true, 1)).toBe('Label added to 1 email(s)');
    expect(labelUnchangedMessage('UNREAD', true, 3)).toBe('3 email(s) already unread');
    expect(labelUnchangedMessage('Label_1', true, 3)).toBe('3 email(s) already had this label');
  });
});
