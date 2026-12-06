// Words, cards and quotes from the Obsi apps (ObsiRead, ObsiTube, ObsiLearn, Obsi Bible).
// The apps keep one vocabulary for every app and device in the vault, in Obsi/<App>/Sync/vocabulary-<device>.json.
// Cards you write on a computer are in Obsi/Cards.md. This file only reads them, never writes.
// No Obsidian parts, so it can be tested on its own.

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
		out.push({ id: "obsi:" + key, kind: kindOf(w.kind), word, meaning: str(w.meaning), context: str(w.context), source: str(w.source), known: w.status === "mastered" });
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
