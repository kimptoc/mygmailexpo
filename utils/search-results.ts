import type { Email } from '@/types/gmail';

/** A label change for one email. It lists only labels that really change, so it can be undone exactly. */
export interface LabelChange {
  id: string;
  addLabelIds: string[];
  removeLabelIds: string[];
}

type LabelledEmail = Pick<Email, 'id' | 'labelIds'>;

// An email is filed out of these when it moves. Any other labels stay, as they do in Gmail.
const MOVED_FROM_LABEL_IDS = ['INBOX', 'TRASH', 'SPAM'];

/**
 * Changes that move emails which can each be in a different folder, such as search results.
 * Emails that are already in the target folder and nowhere else are left out.
 */
export function getMoveChanges(emails: LabelledEmail[], targetLabelId: string): LabelChange[] {
  return emails
    .map(({ id, labelIds }) => ({
      id,
      addLabelIds: labelIds.includes(targetLabelId) ? [] : [targetLabelId],
      removeLabelIds: MOVED_FROM_LABEL_IDS.filter(
        labelId => labelId !== targetLabelId && labelIds.includes(labelId)
      ),
    }))
    .filter(change => change.addLabelIds.length > 0 || change.removeLabelIds.length > 0);
}

export function undoLabelChanges(changes: LabelChange[]): LabelChange[] {
  return changes.map(({ id, addLabelIds, removeLabelIds }) => ({
    id,
    addLabelIds: removeLabelIds,
    removeLabelIds: addLabelIds,
  }));
}

/** Shows finished moves in the results. Gmail leaves Trash and Spam out of searches, so those emails go. */
export function applyMoveToResults<T extends LabelledEmail>(
  emails: T[],
  changes: LabelChange[],
  succeededIds: string[]
): T[] {
  const succeeded = new Set(succeededIds);
  const doneChanges = new Map(
    changes.filter(change => succeeded.has(change.id)).map(change => [change.id, change])
  );
  return emails.flatMap(email => {
    const change = doneChanges.get(email.id);
    if (!change) return [email];
    if (change.addLabelIds.some(id => id === 'TRASH' || id === 'SPAM')) return [];
    const kept = email.labelIds.filter(id => !change.removeLabelIds.includes(id));
    return [{ ...email, labelIds: [...kept, ...change.addLabelIds] }];
  });
}
