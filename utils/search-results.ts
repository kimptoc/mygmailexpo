import type { Email } from '@/types/gmail';
import { withLabel, withoutLabel } from '@/utils/add-label';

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

/** Gmail leaves Trash and Spam out of a search unless it asks for them, as in:trash does and -in:trash doesn't. */
export function searchCovers(searchQuery: string, folderId: 'TRASH' | 'SPAM'): boolean {
  if (new RegExp(`-(?:in|label):"?${folderId}\\b`, 'i').test(searchQuery)) return false;
  const withoutExcludedGroups = searchQuery.replace(/-(\([^)]*\)|\{[^}]*\})/g, ' ');
  const folders = withoutExcludedGroups.matchAll(/(?:^|[\s({])(?:in|label):"?(trash|spam|anywhere)\b/gi);
  return [...folders].some(([, name]) => ['ANYWHERE', folderId].includes(name.toUpperCase()));
}

/** Shows finished moves in the results. Emails now in Trash or Spam go, unless the search covers those. */
export function applyMoveToResults<T extends LabelledEmail>(
  emails: T[],
  changes: LabelChange[],
  succeededIds: string[],
  searchQuery: string
): T[] {
  const succeeded = new Set(succeededIds);
  const doneChanges = new Map(
    changes.filter(change => succeeded.has(change.id)).map(change => [change.id, change])
  );
  return emails.flatMap(email => {
    const change = doneChanges.get(email.id);
    if (!change) return [email];
    const moved = change.addLabelIds.reduce(
      withLabel,
      change.removeLabelIds.reduce(withoutLabel, email)
    );
    const isGone = (['TRASH', 'SPAM'] as const).some(
      folderId => moved.labelIds.includes(folderId) && !searchCovers(searchQuery, folderId)
    );
    return isGone ? [] : [moved];
  });
}
