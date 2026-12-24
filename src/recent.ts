// Remembered picks for "Add a note or folder…": the folders you added from last time come first next time.

/** How many recent folders are kept. */
export const RECENT_MAX = 5;

/** The folder a note or folder path is in: "School/Heart.md" gives "School". The vault root gives "". */
export function parentOf(path: string): string {
	const i = path.lastIndexOf("/");
	return i < 0 ? "" : path.slice(0, i);
}

/** `list` with `folder` moved to the front, at most `max` long. The root ("") is never kept. */
export function rememberFolder(list: string[], folder: string, max = RECENT_MAX): string[] {
	if (!folder) return list.slice(0, max);
	return [folder, ...list.filter((f) => f !== folder)].slice(0, max);
}

/**
 * Where a path stands among the recent folders: 0 for the newest, Infinity when it is in none.
 * A folder counts as itself; a note counts by the folder it is directly in.
 */
export function recentRank(path: string, isFolder: boolean, recent: string[]): number {
	const at = recent.indexOf(isFolder ? path : parentOf(path));
	return at < 0 ? Infinity : at;
}

/**
 * The pick order: recent ones first (newest folder first), the rest after, each group in its own order.
 * Sorting is stable, so items in the same group keep the order they came in.
 */
export function recentFirst<T>(items: T[], rank: (t: T) => number): T[] {
	return items
		.map((t, i) => ({ t, i, r: rank(t) }))
		.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r - b.r))
		.map((x) => x.t);
}

/** Cleans a saved list: strings only, no blanks, no repeats, at most `max`. */
export function cleanRecent(v: unknown, max = RECENT_MAX): string[] {
	if (!Array.isArray(v)) return [];
	return [...new Set(v.filter((f): f is string => typeof f === "string" && !!f.trim()))].slice(0, max);
}

/** The list after a folder was renamed or moved: the folder itself and the folders inside it follow it. */
export function renameRecent(list: string[], oldPath: string, newPath: string): string[] {
	const moved = list.map((f) => (f === oldPath ? newPath : f.startsWith(oldPath + "/") ? newPath + f.slice(oldPath.length) : f));
	return [...new Set(moved)];
}
