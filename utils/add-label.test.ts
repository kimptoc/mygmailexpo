import { canAddLabel, getIdsWithoutLabel, withLabel, withoutLabel } from './add-label';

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
