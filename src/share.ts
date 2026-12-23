// The files shared with the Obsi apps, in the apps' sync-file format:
// {"v":1,"device":"…","name":"…","at":ms,"items":{"<id>":{"at":ms,"data":…}},"gone":{"<id>":ms}}
// Each device writes only its own file and reads the others'. Per id the newest "at" wins, and a "gone"
// time at or after it removes it. No Obsidian parts, so it can be tested on its own.
import type { ObsiItem } from "./obsi";

export interface SyncEntry {
	at: number;
	data: unknown;
}

export interface SyncFile {
	v: number;
	device: string;
	name: string;
	at: number;
	items: Record<string, SyncEntry>;
	gone: Record<string, number>;
}

/** Files to read: Obsi/<App>/Sync/topics-<device>.json and review-<device>.json, and Obsi/<App>/Review/picked-<device>.json. */
export const TOPICS_FILE = /(^|\/)Sync\/topics-[^/]+\.json$/;
export const REVIEW_FILE = /(^|\/)Sync\/review-[^/]+\.json$/;
export const PICKED_FILE = /(^|\/)Review\/picked-[^/]+\.json$/;
/** "Fuzzy" in an app's quick look: Obsi/<App>/Sync/fuzzy-<device>.json. */
export const FUZZY_FILE = /(^|\/)Sync\/fuzzy-[^/]+\.json$/;

/** This plugin's folder among the apps' folders: <Obsi root>/Spaced Writing/Sync. */
export const OWN_APP_FOLDER = "Spaced Writing";

const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");

function parseFile(text: string): SyncFile | null {
	try {
		const j = JSON.parse(text) as Partial<SyncFile>;
		if (!j || typeof j !== "object") return null;
		return { v: 1, device: str(j.device), name: str(j.name), at: num(j.at), items: j.items && typeof j.items === "object" ? j.items : {}, gone: j.gone && typeof j.gone === "object" ? j.gone : {} };
	} catch {
		return null;
	}
}

/** Every live item in these sync files: per id the newest "at" wins, and a "gone" at or after it removes it. */
export function mergeSyncTexts(texts: string[]): Map<string, SyncEntry> {
	const best = new Map<string, SyncEntry>();
	const gone = new Map<string, number>();
	for (const t of texts) {
		const f = parseFile(t);
		if (!f) continue;
		for (const [id, e] of Object.entries(f.items)) {
			const at = num(e?.at);
			const had = best.get(id);
			if (e && e.data != null && (!had || at > had.at)) best.set(id, { at, data: e.data });
		}
		for (const [id, at] of Object.entries(f.gone)) gone.set(id, Math.max(gone.get(id) ?? 0, num(at)));
	}
	for (const [id, at] of gone) {
		const e = best.get(id);
		if (e && at >= e.at) best.delete(id);
	}
	return best;
}

/**
 * When you tapped Fuzzy on each topic in an app's quick look. Per topic the newest written copy wins, from
 * every device. Its data.at is when you tapped it; 0 means you took it back, so the topic is left out.
 */
export function fuzzyTimes(texts: string[]): Map<string, number> {
	const out = new Map<string, number>();
	for (const [id, e] of mergeSyncTexts(texts)) {
		const at = num((e.data as { at?: unknown } | null)?.at);
		if (at > 0) out.set(id, at);
	}
	return out;
}

/**
 * When you tapped Fuzzy on a topic, if that was after you last wrote about it here; 0 when not. Both are keyed by
 * the topic's id, so an app item with no note clears the same way a note does.
 */
export function fuzzySince(fuzzy: ReadonlyMap<string, number>, wroteAt: Readonly<Record<string, number>>, id: string): number {
	const at = fuzzy.get(id) ?? 0;
	return at > (wroteAt[id] ?? 0) ? at : 0;
}

/** Topics still marked Fuzzy (tapped after you last wrote about them), the newest first. */
export function stillFuzzy(fuzzy: ReadonlyMap<string, number>, wroteAt: Readonly<Record<string, number>>): string[] {
	return [...fuzzy]
		.filter(([id]) => fuzzySince(fuzzy, wroteAt, id) > 0)
		.sort((a, b) => b[1] - a[1])
		.map(([id]) => id);
}

/** You wrote about a topic (it was graded here): its Fuzzy mark ends. Any topic, with a note or not. */
export function markWritten(wroteAt: Record<string, number>, id: string, now: number): void {
	wroteAt[id] = now;
}

/** This plugin's own file, with some items put in or changed. Other items in it stay. */
export function putInSyncFile(existing: string | null, device: string, put: Record<string, SyncEntry>, now: number): string {
	const old = existing ? parseFile(existing) : null;
	const items = { ...(old?.items ?? {}), ...put };
	const gone = { ...(old?.gone ?? {}) };
	for (const id of Object.keys(put)) delete gone[id];
	const file: SyncFile = { v: 1, device, name: "Spaced Writing", at: now, items, gone };
	return JSON.stringify(file);
}

/** What this device knew at the last write: a fingerprint and change time per item, and removals. */
export interface OwnState {
	known: Record<string, { hash: string; at: number }>;
	gone: Record<string, number>;
}

/**
 * The topics file this device writes: every topic now, each with the time it last changed, and the
 * topics that went, with when. A topic whose data is the same keeps its old time.
 */
export function topicsFile(state: OwnState, now: Record<string, unknown>, device: string, time: number, hash: (s: string) => string): { text: string; state: OwnState; changed: boolean } {
	const known = { ...state.known };
	const gone = { ...state.gone };
	let changed = false;
	const items: Record<string, SyncEntry> = {};
	for (const [id, data] of Object.entries(now)) {
		const h = hash(JSON.stringify(data));
		if (known[id]?.hash !== h) {
			known[id] = { hash: h, at: time };
			changed = true;
		}
		delete gone[id];
		items[id] = { at: known[id].at, data };
	}
	for (const id of Object.keys(known)) {
		if (id in now) continue;
		delete known[id];
		gone[id] = time;
		changed = true;
	}
	// Removals are kept 180 days, like the apps, so every device sees them.
	for (const [id, at] of Object.entries(gone)) if (time - at > 180 * 86400000) delete gone[id];
	const file: SyncFile = { v: 1, device, name: "Spaced Writing", at: time, items, gone };
	return { text: JSON.stringify(file), state: { known, gone }, changed };
}

/** The highlights an app picked to memorize: Obsi/<App>/Review/picked-<device>.json, every device, one list. */
export function parsePicked(texts: string[], app: string): ObsiItem[] {
	const byId = new Map<string, ObsiItem>();
	for (const t of texts) {
		let j: { app?: unknown; items?: unknown };
		try {
			j = JSON.parse(t) as typeof j;
		} catch {
			continue;
		}
		const name = str(j.app) || app;
		for (const raw of Array.isArray(j.items) ? (j.items as Record<string, unknown>[]) : []) {
			const hid = str(raw?.id);
			const text = str(raw?.text).replace(/\s+/g, " ").trim();
			if (!hid || !text || byId.has(hid)) continue;
			const about = str(raw.about).replace(/\s+/g, " ").trim();
			byId.set(hid, {
				id: `hl:${app}:${hid}`,
				kind: "highlight",
				word: text,
				meaning: str(raw.note).trim(),
				context: str(raw.place).trim(),
				source: str(raw.title).trim(),
				known: false,
				app: name,
				folder: app,
				hid,
				...(about ? { about } : {}),
			});
		}
	}
	return [...byId.values()];
}
