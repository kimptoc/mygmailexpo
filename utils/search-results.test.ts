import { applyMoveToResults, getMoveChanges, searchCovers, undoLabelChanges } from './search-results';

const inInbox = { id: 'inbox', labelIds: ['INBOX', 'UNREAD', 'Label_other'] };
const archived = { id: 'archived', labelIds: ['Label_other'] };
const inTarget = { id: 'target', labelIds: ['Label_target'] };
const inBoth = { id: 'both', labelIds: ['INBOX', 'Label_target'] };
const inTrash = { id: 'trash', labelIds: ['TRASH'] };

describe('getMoveChanges', () => {
  it('takes emails out of the inbox only when they are in it', () => {
    expect(getMoveChanges([inInbox, archived], 'Label_target')).toEqual([
      { id: 'inbox', addLabelIds: ['Label_target'], removeLabelIds: ['INBOX'] },
      { id: 'archived', addLabelIds: ['Label_target'], removeLabelIds: [] },
    ]);
  });

  it('skips emails that are already there, but still files them out of the inbox', () => {
    expect(getMoveChanges([inTarget, inBoth], 'Label_target')).toEqual([
      { id: 'both', addLabelIds: [], removeLabelIds: ['INBOX'] },
    ]);
  });

  it('never adds and removes the same label', () => {
    expect(getMoveChanges([inInbox, inTrash], 'INBOX')).toEqual([
      { id: 'trash', addLabelIds: ['INBOX'], removeLabelIds: ['TRASH'] },
    ]);
  });
});

describe('undoLabelChanges', () => {
  it('does not put emails in the inbox that were not there, or take off labels they had', () => {
    expect(undoLabelChanges(getMoveChanges([archived, inBoth], 'Label_target'))).toEqual([
      { id: 'archived', addLabelIds: [], removeLabelIds: ['Label_target'] },
      { id: 'both', addLabelIds: ['INBOX'], removeLabelIds: [] },
    ]);
  });
});

describe('applyMoveToResults', () => {
  it('keeps moved emails in the results with their new labels, and leaves failed ones alone', () => {
    const emails = [inInbox, archived];
    const changes = getMoveChanges(emails, 'Label_target');
    expect(applyMoveToResults(emails, changes, ['inbox'], 'bob')).toEqual([
      { id: 'inbox', labelIds: ['UNREAD', 'Label_other', 'Label_target'], isUnread: true },
      archived,
    ]);
  });

  it('drops emails moved to Trash, unless the search covers Trash', () => {
    const changes = getMoveChanges([archived], 'TRASH');
    expect(applyMoveToResults([inInbox, archived], changes, ['archived'], 'bob')).toEqual([inInbox]);
    expect(applyMoveToResults([inInbox, archived], changes, ['archived'], 'in:anywhere bob')).toEqual([
      inInbox,
      { id: 'archived', labelIds: ['Label_other', 'TRASH'], isUnread: false },
    ]);
  });
});

describe('searchCovers', () => {
  it.each([
    ['in:trash', true, false],
    ['from:bob In:Spam', false, true],
    ['{in:inbox in:trash}', true, false],
    ['label:trash', true, false],
    ['in:anywhere bob', true, true],
    ['in:anywhere -in:trash', false, true],
    ['bob', false, false],
    ['-in:trash bob', false, false],
    ['-(in:trash) bob', false, false],
    ['-{in:inbox in:trash}', false, false],
    ['trash collection', false, false],
    ['in:trashy', false, false],
  ])('%s', (query, trash, spam) => {
    expect(searchCovers(query, 'TRASH')).toBe(trash);
    expect(searchCovers(query, 'SPAM')).toBe(spam);
  });

  it('drops an email moved to Spam from a search of Trash', () => {
    const changes = getMoveChanges([inTrash], 'SPAM');
    expect(applyMoveToResults([inTrash], changes, ['trash'], 'in:trash')).toEqual([]);
  });
});
