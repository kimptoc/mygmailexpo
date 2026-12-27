import { SESSION_EXPIRED_MESSAGE } from '@/services/gmailApiAuth';
import type { GmailLabel } from '@/types/folder';

/** The label name to offer for the typed text, or null when it's blank or already in use. */
export function getNewLabelName(typedText: string, labels: Pick<GmailLabel, 'name'>[]): string | null {
  const name = typedText.trim();
  if (!name) return null;
  // Gmail ignores case when it decides whether a name is taken.
  const lowerName = name.toLowerCase();
  return labels.some(label => label.name.toLowerCase() === lowerName) ? null : name;
}

export function isLabelNameTaken(error: unknown): boolean {
  return getStatus(error) === 409;
}

export function createLabelErrorMessage(error: unknown, name: string): string {
  if (isLabelNameTaken(error)) {
    return `Gmail already has a label called "${name}", or one too similar to it. Pick it from the list or try another name.`;
  }
  const status = getStatus(error);
  if (status === 400) return `Gmail doesn't allow the label name "${name}". Try another name.`;
  if (status === 401 || (error instanceof Error && error.message === SESSION_EXPIRED_MESSAGE)) {
    return SESSION_EXPIRED_MESSAGE;
  }
  return `Couldn't create the label "${name}". Your emails haven't moved. Please try again.`;
}

function getStatus(error: unknown): number | undefined {
  return (error as { status?: number } | null | undefined)?.status;
}
