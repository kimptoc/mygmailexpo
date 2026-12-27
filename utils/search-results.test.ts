import { applyMoveToResults, getMoveChanges, searchesTrashOrSpam, undoLabelChanges } from './search-results';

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

describe('searchesTrashOrSpam', () => {
  it.each(['in:trash', 'from:bob In:Spam', '{in:inbox in:trash}', 'in:anywhere bob', 'label:trash'])(
    'is true for %s',
    query => expect(searchesTrashOrSpam(query)).toBe(true)
  );

  it.each(['bob', '-in:trash bob', 'in:inbox', 'trash collection', 'in:trashy'])(
    'is false for %s',
    query => expect(searchesTrashOrSpam(query)).toBe(false)
  );
});
