/** The version of the installed app, such as "1.0.0 (12)", or null on the website. */
export function formatAppVersion(version: string | null, build: string | null): string | null {
  if (!version) return null;
  return build ? `${version} (${build})` : version;
}

/** When the running JavaScript was bundled, in the device's own date format. */
export function formatBundleDate(isoDate: string | undefined): string {
  const date = isoDate ? new Date(isoDate) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
