/** Snapshot files live under the site's base path, so the build also works from a subfolder (GitHub Pages). */
// Outside Vite (bun test) there is no BASE_URL.
const SNAPSHOTS_URL = `${import.meta.env.BASE_URL ?? "/"}snapshots`;

export function snapshotUrl(path: string): string {
  return `${SNAPSHOTS_URL}/${path}`;
}
