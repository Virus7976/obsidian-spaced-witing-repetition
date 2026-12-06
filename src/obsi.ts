// Words, cards and quotes from the Obsi apps (ObsiRead, ObsiTube, ObsiLearn, Obsi Bible).
// The apps keep one vocabulary for every app and device in the vault, in Obsi/<App>/Sync/vocabulary-<device>.json.
// Cards you write on a computer are in Obsi/Cards.md. This file only reads them, never writes.
// No Obsidian parts, so it can be tested on its own.
import type { CardState } from "./fsrs";

export type ObsiKind = "word" | "card" | "quote";

export interface ObsiItem {
	/** "obsi:" and the word in lower case, the same id the apps use. */
	id: string;
	kind: ObsiKind;
	/** The word, the front of a card, or the quote. */
	word: string;
	/** The meaning, or the back of a card. */
	meaning: string;
	/** The sentence the word was in. */
	context: string;
	/** The book, video or person it is from. */
	source: string;
	/** You marked it Known in the app. */
	known: boolean;
	/** The whole word as the apps keep it, newest copy. Only for words from the sync files. */
	data?: Record<string, unknown>;
	/** Its schedule in the apps' Review, when it has one. */
	card?: AppCard;
}

/** A word's place in the apps' Review (ReviewCard in the apps). Every field may be missing. */
export interface AppCard {
	id?: string;
	due?: number;
	/** How many times you knew it. */
	step?: number;
	dropped?: boolean;
	/** FSRS. 0: not set yet. */
	stability?: number;
	difficulty?: number;
	lastAt?: number;
	/** 0 new, 1 learning, 2 review, 3 learning it again. */
	state?: number;
	learnStep?: number;
	lapses?: number;
	firstAt?: number;
	buriedUntil?: number;
	chosen?: boolean;
}

/** A sync file path, like "Obsi/ObsiRead/Sync/vocabulary-20409300.json". */
export const SYNC_FILE = /(^|\/)Sync\/vocabulary-[^/]+\.json$/;

/** The Obsi folder for a sync file path: "Obsi" for "Obsi/ObsiRead/Sync/vocabulary-1.json". */
export function obsiRoot(syncPath: string): string {
	const parts = syncPath.split("/");
	return parts.slice(0, Math.max(0, parts.length - 3)).join("/");
}

interface RawWord {
	word?: unknown;
	status?: unknown;
	context?: unknown;
	source?: unknown;
	meaning?: unknown;
	gone?: unknown;
	kind?: unknown;
	at?: unknown;
	addedAt?: unknown;
	card?: unknown;
	knewIt?: unknown;
}

const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : 0);

function kindOf(v: unknown): ObsiKind {
	return v === "card" ? "card" : v === "quote" ? "quote" : "word";
}

/**
 * Every word in the sync files, merged: per word the newest change wins, as in the apps.
 * Removed words are left out. A file that cannot be read is skipped.
 */
export function parseSync(texts: string[]): ObsiItem[] {
	const newest = new Map<string, { at: number; w: RawWord | null }>();
	for (const text of texts) {
		let j: unknown;
		try {
			j = JSON.parse(text);
		} catch {
			continue;
		}
		const file = j as { items?: Record<string, { at?: unknown; data?: RawWord | null }>; gone?: Record<string, unknown> };
		for (const [id, e] of Object.entries(file.items ?? {})) {
			const w = (e?.data ?? null);
			if (!w) continue;
			const key = id.toLowerCase();
			const at = num(e.at) || num(w.at) || num(w.addedAt);
			const had = newest.get(key);
			if (!had || at >= had.at) newest.set(key, { at, w });
		}
		for (const [id, when] of Object.entries(file.gone ?? {})) {
			const key = id.toLowerCase();
			const at = num(when);
			const had = newest.get(key);
			if (!had || at >= had.at) newest.set(key, { at, w: null });
		}
	}
	const out: ObsiItem[] = [];
	for (const [key, { w }] of newest) {
		if (!w || w.gone === true) continue;
		const word = str(w.word);
		if (!word) continue;
		const card = w.card && typeof w.card === "object" ? (w.card as AppCard) : undefined;
		out.push({ id: "obsi:" + key, kind: kindOf(w.kind), word, meaning: str(w.meaning), context: str(w.context), source: str(w.source), known: w.status === "mastered", data: { ...(w as Record<string, unknown>) }, card });
	}
	return out;
}

/** Markdown down to plain words: links to their names, marks and bold taken off. */
function plain(s: string): string {
	return s
		.replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1")
		.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
		.split("==").join("")
		.split("**").join("")
		.replace(/\s+/g, " ")
		.trim();
}

const isSource = (l: string) => /^(—|– |-- |~ )/.test(l);
const sourceOf = (l: string) => plain(l.replace(/^[—–\-~ ]+/, ""));

/**
 * The cards and quotes in Obsi/Cards.md, read the same way the apps read it:
 * "Front :: Back" is a card, a > quote is a quote, and a line starting with — under it is its source.
 */
export function parseCards(text: string): ObsiItem[] {
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	const out: ObsiItem[] = [];
	let i = 0;
	if (lines[0]?.trim() === "---") {
		i = 1;
		while (i < lines.length && lines[i].trim() !== "---") i++;
		i++;
	}
	let code = false;
	while (i < lines.length) {
		const line = lines[i].trim();
		if (line.startsWith("```")) {
			code = !code;
			i++;
			continue;
		}
		if (code || !line || line.startsWith("#") || line.startsWith("%%")) {
			i++;
			continue;
		}
		if (line.startsWith(">")) {
			const parts: string[] = [];
			while (i < lines.length && lines[i].trim().startsWith(">")) {
				const l = lines[i].trim().replace(/^>+/, "").trim();
				if (!l.startsWith("[!")) parts.push(l);
				i++;
			}
			let from = "";
			if (parts.length && isSource(parts[parts.length - 1])) from = sourceOf(parts.pop() ?? "");
			else if (i < lines.length && isSource(lines[i].trim())) {
				from = sourceOf(lines[i].trim());
				i++;
			}
			const quote = plain(parts.join(" "));
			if (quote.length >= 3) out.push({ id: "obsi:" + quote.toLowerCase(), kind: "quote", word: quote, meaning: "", context: "", source: from, known: false });
			continue;
		}
		const at = line.indexOf("::");
		if (at > 0) {
			const front = plain(line.slice(0, at).replace(/^[-*] /, ""));
			const back = plain(line.slice(at + 2));
			if (front && back) out.push({ id: "obsi:" + front.toLowerCase(), kind: "card", word: front, meaning: back, context: "", source: "", known: false });
		}
		i++;
	}
	const seen = new Set<string>();
	return out.filter((o) => !seen.has(o.id) && !!seen.add(o.id));
}

/** Both lists as one, the sync files first (they carry the apps' changes). */
export function mergeItems(sync: ObsiItem[], cards: ObsiItem[]): ObsiItem[] {
	const seen = new Set(sync.map((s) => s.id));
	return [...sync, ...cards.filter((c) => !seen.has(c.id))];
}

/** What the item really says, as markdown for the check. */
export function itemText(o: ObsiItem): string {
	const lines: string[] = [];
	if (o.kind === "quote") lines.push(`> ${o.word}`);
	else lines.push(`**${o.word}**${o.meaning ? ": " + o.meaning : ""}`);
	if (o.context) lines.push("", `> ${o.context}`);
	if (o.source) lines.push("", `— ${o.source}`);
	return lines.join("\n");
}

/** The name shown for an item: the word, or the start of a long quote. */
export function itemTitle(o: ObsiItem): string {
	return o.word.length > 80 ? o.word.slice(0, 77).trimEnd() + "…" : o.word;
}

/** The id the apps use for a word in Review: "vocab:" and the word in lower case. */
export function appCardId(o: ObsiItem): string {
	return "vocab:" + o.word.toLowerCase();
}

/**
 * The apps' schedule as one of ours. Null when the apps have not reviewed it yet.
 * An older card with no FSRS memory keeps only its due date.
 */
export function fromAppCard(c: AppCard | undefined, now: number): CardState | null {
	const last = num(c?.lastAt);
	if (!c || !last || c.dropped) return null;
	const stability = num(c.stability);
	return {
		stability,
		difficulty: stability > 0 ? num(c.difficulty) || 5 : 0,
		due: num(c.due) || now,
		last,
		reps: Math.max(1, num(c.step)),
		lapses: num(c.lapses),
		recent: [],
	};
}

/** The word as the apps keep it, after you checked it here: its Review card moved on, and changed now. */
export function reviewedWord(o: ObsiItem, s: CardState, right: boolean, now: number): Record<string, unknown> {
	const old = o.card ?? {};
	const card: AppCard = {
		...old,
		id: appCardId(o),
		due: s.due,
		step: num(old.step) + (right ? 1 : 0),
		dropped: false,
		stability: s.stability,
		difficulty: s.difficulty,
		lastAt: now,
		// The apps' "review" or "learning it again". Our gaps are whole days, so no learning steps.
		state: right ? 2 : num(old.state) >= 2 ? 3 : 1,
		learnStep: 0,
		lapses: s.lapses,
		firstAt: num(old.firstAt) || now,
		chosen: true,
	};
	const data = { ...(o.data ?? { word: o.word }) };
	if (right) data.knewIt = num(data.knewIt) + 1;
	return { ...data, card, at: now };
}

/**
 * This plugin's own sync file, with one word put in or changed. The apps read it like another device's
 * file: per word the newest change wins. Only words checked here are in it.
 */
export function ownSyncFile(existing: string | null, device: string, word: Record<string, unknown>, now: number): string {
	let file: { v: number; device: string; name: string; at: number; items: Record<string, { at: number; data: unknown }>; gone: Record<string, number> };
	try {
		const j = JSON.parse(existing ?? "") as typeof file;
		file = { v: 1, device, name: "Spaced Writing", at: now, items: j.items && typeof j.items === "object" ? j.items : {}, gone: {} };
	} catch {
		file = { v: 1, device, name: "Spaced Writing", at: now, items: {}, gone: {} };
	}
	file.items[str(word.word).toLowerCase()] = { at: now, data: word };
	return JSON.stringify(file);
}
