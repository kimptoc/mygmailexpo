import { GmailApiError, SESSION_EXPIRED_MESSAGE } from '@/services/gmailApiAuth';
import { createLabelErrorMessage, getNewLabelName, isLabelNameTaken } from './new-label';

describe('getNewLabelName', () => {
  const labels = [{ name: 'INBOX' }, { name: 'Receipts' }, { name: 'Work/Projects' }];

  it('offers the trimmed text', () => {
    expect(getNewLabelName('  Travel plans ', labels)).toBe('Travel plans');
  });

  it('offers nothing for blank text', () => {
    expect(getNewLabelName('', labels)).toBeNull();
    expect(getNewLabelName('   ', labels)).toBeNull();
  });

  it('offers nothing when the name is in use, whatever its case', () => {
    expect(getNewLabelName('receipts', labels)).toBeNull();
    expect(getNewLabelName('Inbox', labels)).toBeNull();
    expect(getNewLabelName(' work/projects ', labels)).toBeNull();
  });

  it('offers a name that is only part of an existing one', () => {
    expect(getNewLabelName('Receipt', labels)).toBe('Receipt');
    expect(getNewLabelName('Projects', labels)).toBe('Projects');
  });
});

describe('createLabelErrorMessage', () => {
  it('says when the name is taken', () => {
    const error = new GmailApiError(409, 'Label name exists or conflicts');
    expect(isLabelNameTaken(error)).toBe(true);
    expect(createLabelErrorMessage(error, 'Travel')).toContain('already has a label called "Travel"');
  });

  it('says when Gmail does not allow the name', () => {
    const error = new GmailApiError(400, 'Invalid label name');
    expect(createLabelErrorMessage(error, 'Spam')).toContain('doesn\'t allow the label name "Spam"');
  });

  it('asks to sign in again when the session has expired', () => {
    expect(createLabelErrorMessage(new Error(SESSION_EXPIRED_MESSAGE), 'Travel')).toBe(SESSION_EXPIRED_MESSAGE);
    expect(createLabelErrorMessage(new GmailApiError(401, 'Invalid Credentials'), 'Travel')).toBe(SESSION_EXPIRED_MESSAGE);
  });

  it('says the emails have not moved for anything else', () => {
    expect(createLabelErrorMessage(new TypeError('Failed to fetch'), 'Travel')).toContain("haven't moved");
    expect(createLabelErrorMessage(new GmailApiError(503, 'Unavailable'), 'Travel')).toContain("haven't moved");
    expect(createLabelErrorMessage(undefined, 'Travel')).toContain("haven't moved");
  });
});
