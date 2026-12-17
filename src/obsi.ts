// Words, cards and quotes from the Obsi apps (ObsiRead, ObsiTube, ObsiLearn, Obsi Bible).
// The apps keep one vocabulary for every app and device in the vault, in Obsi/<App>/Sync/vocabulary-<device>.json.
// Cards you write on a computer are in Obsi/Cards.md. This file only reads them, never writes.
// No Obsidian parts, so it can be tested on its own.
import { clozeFull, clozeParts, isCloze } from "./cards";
import { sharedCard, type CardState } from "./fsrs";
import type { WordInfo } from "./words";

export type ObsiKind = "word" | "card" | "quote" | "highlight";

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
	/** What to show as the meaning, when it is better than the saved one. Only in memory, never saved. */
	shown?: string;
	/** Cloze cards: the whole line as written, with the {{c1::…}} marks. */
	full?: string;
	/** You marked it Known in the app. */
	known: boolean;
	/** The whole word as the apps keep it, newest copy. Only for words from the sync files. */
	data?: Record<string, unknown>;
	/** Its schedule in the apps' Review, when it has one. */
	card?: AppCard;
	/** Highlights: the app name, its folder under the Obsi root, and the highlight id the app uses. */
	app?: string;
	folder?: string;
	hid?: string;
	/** Highlights: what led to it, who speaks, why it matters. The apps' AI wrote it once, from the text before the quote. */
	about?: string;
	/** A card from a card note (categories: [[Cards]]): that note's path. Not set for Cards.md. */
	file?: string;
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
			// A removal at the same time wins, whichever file is read first (as in share.ts).
			if (!had || at > had.at || (at === had.at && had.w)) newest.set(key, { at, w });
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
		// Links become their text. Pictures ("![[x.png]]", "![](x.png)") stay.
		.replace(/(!?)\[([^\]]*)\]\(([^)]*)\)/g, (m: string, pic: string, text: string) => (pic ? m : text))
		.replace(/(!?)\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, (m: string, pic: string, text: string) => (pic ? m : text))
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
		// A %% comment %% over many lines: nothing in it is a card.
		if (!code && line.startsWith("%%") && (line === "%%" || !line.slice(2).includes("%%"))) {
			i++;
			while (i < lines.length && !lines[i].includes("%%")) i++;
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
		const raw = line.replace(/^[-*] /, "");
		if (isCloze(raw)) {
			const whole = plain(clozeFull(raw));
			for (const c of clozeParts(raw)) {
				const cue = plain(c.cue);
				out.push({ id: `obsi:cloze:${whole.toLowerCase()}:c${c.n}`, kind: "card", word: cue, meaning: plain(c.answer), context: whole, source: "", known: false, full: raw });
			}
			i++;
			continue;
		}
		const rev = line.indexOf(":::");
		if (rev > 0) {
			const front = plain(line.slice(0, rev).replace(/^[-*] /, ""));
			const back = plain(line.slice(rev + 3));
			if (front && back) {
				out.push({ id: "obsi:" + front.toLowerCase(), kind: "card", word: front, meaning: back, context: "", source: "", known: false });
				out.push({ id: "obsi:rev:" + back.toLowerCase(), kind: "card", word: back, meaning: front, context: "", source: "", known: false });
			}
			i++;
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

/**
 * The sync files' texts, with a file that cannot be read now (a phone sync is writing it) taken from its
 * last good copy. So its words do not vanish for a moment. `kept` holds the last good text per path.
 */
export function goodTexts(kept: Map<string, string>, files: { path: string; text: string }[]): string[] {
	const out: string[] = [];
	for (const { path, text } of files) {
		let ok = false;
		try {
			ok = !!text && typeof JSON.parse(text) === "object";
		} catch {
			ok = false;
		}
		if (ok) kept.set(path, text);
		const t = ok ? text : kept.get(path);
		if (t !== undefined) out.push(t);
	}
	// Files that are gone are not kept.
	const now = new Set(files.map((f) => f.path));
	for (const p of [...kept.keys()]) if (!now.has(p)) kept.delete(p);
	return out;
}

/**
 * The words seen so far, and the ones that are new since the last look. A word that was missing for a
 * while (a file could not be read) is not new when it comes back. Null `seen`: the first look, nothing is new.
 */
export function newlySeen(seen: Set<string> | null, ids: string[]): { seen: Set<string>; added: string[] } {
	if (!seen) return { seen: new Set(ids), added: [] };
	const added = ids.filter((id) => !seen.has(id));
	return { seen: new Set([...seen, ...ids]), added };
}

/** Both lists as one, the sync files first (they carry the apps' changes). */
export function mergeItems(sync: ObsiItem[], cards: ObsiItem[]): ObsiItem[] {
	const seen = new Set(sync.map((s) => s.id));
	return [...sync, ...cards.filter((c) => !seen.has(c.id))];
}

/** What the item really says, as markdown for the check. */
export function itemText(o: ObsiItem): string {
	const lines: string[] = [];
	if (o.kind === "highlight") {
		lines.push(`> ${o.word}`);
		if (o.meaning) lines.push("", o.shown ?? o.meaning);
		if (o.about) lines.push("", `**Context:** ${o.about}`);
		const from = [o.source, o.context].filter(Boolean).join(", ");
		if (from) lines.push("", `— ${from}`);
		return lines.join("\n");
	}
	// Cloze: what was hidden, then the whole sentence.
	if (o.full) return [`**${o.meaning}**`, "", `> ${o.context}`].join("\n");
	if (o.kind === "quote") lines.push(`> ${o.word}`);
	else lines.push(`**${o.word}**${o.meaning ? ": " + (o.shown ?? o.meaning) : ""}`);
	if (o.context) lines.push("", `> ${o.context}`);
	if (o.source) lines.push("", `— ${o.source}`);
	return lines.join("\n");
}

/**
 * What shows when you open a row in the side bar. The row shows the front already, so this is only the
 * rest: the back or the meaning, then where it is from.
 */
export function answerText(o: ObsiItem, info?: WordInfo): string {
	if (o.full) return itemText(o);
	const lines: string[] = [];
	// A word: its type and how to say it, from the dictionary, when they are known.
	const head = o.kind === "word" && info ? [info.pos, info.phonetic].filter(Boolean).join(" · ") : "";
	if (head) lines.push(`*${head}*`, "");
	const meaning = o.shown ?? (o.meaning && o.meaning !== "?" ? o.meaning : (info?.meaning ?? ""));
	if (o.kind !== "quote" && meaning) lines.push(meaning);
	if (o.kind === "word" && info?.example) lines.push("", `Example: *${info.example}*`);
	if (o.kind === "word" && info?.synonyms?.length) lines.push("", `Like: ${info.synonyms.slice(0, 5).join(", ")}`);
	if (o.kind !== "highlight" && o.context) lines.push("", `> ${o.context}`);
	if (o.kind === "highlight" && o.about) lines.push("", `**Context:** ${o.about}`);
	const from = o.kind === "highlight" ? [o.source, o.context].filter(Boolean).join(", ") : o.source;
	if (from) lines.push("", `— ${from}`);
	return lines.join("\n").trim() || "_(Nothing more.)_";
}

/**
 * Cards.md without the card, cloze or quote that has this id. A two-way card is one line, so both
 * questions go. Null when it is not there.
 */
export function removeFromCards(text: string, id: string): string | null {
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	for (let i = 0; i < lines.length; i++) {
		const t = lines[i].trim();
		if (!t || t === "---") continue;
		let end = i + 1;
		if (t.startsWith(">")) {
			while (end < lines.length && lines[end].trim().startsWith(">")) end++;
			if (end < lines.length && isSource(lines[end].trim())) end++;
		}
		if (parseCards(lines.slice(i, end).join("\n")).some((o) => o.id === id)) {
			lines.splice(i, end - i);
			// No two blank lines where it was.
			if (i < lines.length && !lines[i].trim() && (i === 0 || !lines[i - 1].trim())) lines.splice(i, 1);
			return lines.join(eol);
		}
		i = end - 1;
	}
	return null;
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
 * The apps' schedule as one of ours: the same ReviewCard shape. Null when the apps have not reviewed it,
 * or dropped it.
 */
export function fromAppCard(c: AppCard | undefined): CardState | null {
	if (!c || !num(c.lastAt) || c.dropped) return null;
	return {
		id: typeof c.id === "string" ? c.id : "",
		due: num(c.due),
		step: num(c.step),
		dropped: false,
		stability: num(c.stability),
		difficulty: num(c.difficulty),
		lastAt: num(c.lastAt),
		state: num(c.state),
		learnStep: num(c.learnStep),
		lapses: num(c.lapses),
		firstAt: num(c.firstAt),
		buriedUntil: num(c.buriedUntil),
		chosen: c.chosen !== false,
	};
}

/** The word as the apps keep it, after you checked it here: its Review card is ours, and it changed now. */
export function reviewedWord(o: ObsiItem, s: CardState, right: boolean, now: number): Record<string, unknown> {
	const data = { ...(o.data ?? { word: o.word }) };
	if (right) data.knewIt = num(data.knewIt) + 1;
	return { ...data, card: sharedCard(s, appCardId(o)), at: now };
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

/**
 * Cards.md with a new back for the card that has this id: "Front :: old" becomes "Front :: new". Only a
 * plain or two-way card, asked front to back. Null when it is not there.
 */
export function editCardBack(text: string, id: string, back: string): string | null {
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	const b = back.replace(/\s+/g, " ").trim();
	if (!b) return null;
	for (let i = 0; i < lines.length; i++) {
		const l = lines[i];
		if (isCloze(l) || !parseCards(l).some((o) => o.id === id && !o.id.startsWith("obsi:rev:"))) continue;
		const rev = l.indexOf(":::");
		const at = rev > 0 ? rev : l.indexOf("::");
		const mark = rev > 0 ? ":::" : "::";
		lines[i] = `${l.slice(0, at).trimEnd()} ${mark} ${b}`;
		return lines.join(eol);
	}
	return null;
}
