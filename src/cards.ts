// New cards, quotes and words, in the same form the Obsi apps read them. No Obsidian parts, so it can be tested on its own.
import { wordForms } from "./words";

/** Lower case, no accents, letters and digits only. */
function norm(s: string): string {
	return s
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "");
}

/** How many letters to change, add or take away to make a into b (stops early past `max`). */
export function editDistance(a: string, b: string, max = 3): number {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		let best = i;
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			best = Math.min(best, cur[j]);
		}
		if (best > max) return max + 1;
		prev = cur;
	}
	return prev[b.length];
}

/**
 * Saved words that loosely match what is typed: the start of the word, a part of it, or a spelling
 * close to it ("ephemral" finds "ephemeral"). Best first, at most `n`.
 */
export function looseMatch(typed: string, words: string[], n = 5): string[] {
	const q = norm(typed);
	if (!q) return [];
	const allow = q.length <= 4 ? 1 : 2;
	const scored: [number, string][] = [];
	for (const w of words) {
		const k = norm(w);
		if (!k) continue;
		let score = -1;
		if (k === q) score = 0;
		else if (k.startsWith(q)) score = 1;
		else if (k.includes(q)) score = 2;
		else {
			const d = Math.min(editDistance(q, k, allow), q.length < k.length ? editDistance(q, k.slice(0, q.length), allow) + 1 : allow + 1);
			if (d <= allow) score = 2 + d;
		}
		if (score >= 0) scored.push([score, w]);
	}
	scored.sort((a, b) => a[0] - b[0] || a[1].length - b[1].length || a[1].localeCompare(b[1]));
	const seen = new Set<string>();
	return scored.map((s) => s[1]).filter((w) => !seen.has(w.toLowerCase()) && !!seen.add(w.toLowerCase())).slice(0, n);
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Your saved words that are in a paragraph, also spelled wrong or in another form ("posterety",
 * "didactically" for "didactic"). Each with the text as written. In the order they come in the paragraph.
 */
export function wordsIn(paragraph: string, words: string[], max = 12): { word: string; found: string }[] {
	const tokens = [...paragraph.matchAll(/[\p{L}][\p{L}'’-]*/gu)].map((m) => ({ text: m[0], at: m.index ?? 0, k: norm(m[0]) })).filter((t) => t.k.length >= 3);
	const flat = norm(paragraph);
	const out: { word: string; found: string; at: number }[] = [];
	const seen = new Set<string>();
	const cands: { w: string; i: number; level: number }[] = [];
	for (const w of words) {
		const k = norm(w);
		if (k.length < 3 || seen.has(k)) continue;
		seen.add(k);
		// A phrase ("bona fide"): only as written.
		if (/\s/.test(w.trim())) {
			if (flat.includes(k)) out.push({ word: w, found: w, at: paragraph.toLowerCase().indexOf(w.toLowerCase().split(/\s+/)[0]) });
			continue;
		}
		// The same word first, then another form of it, then a spelling close to it. Short words: no typos.
		const allow = k.length <= 4 ? 0 : k.length <= 6 ? 1 : 2;
		const stem = k.slice(0, Math.max(4, k.length - 2));
		const forms = new Set([...wordForms(w)].map(norm));
		tokens.forEach((t, i) => {
			if (t.k === k) cands.push({ w, i, level: 0 });
			else if (forms.has(t.k)) cands.push({ w, i, level: 0.5 });
			else if (k.length >= 5 && t.k.startsWith(stem) && t.k.length - k.length <= 4 && t.k.length >= k.length - 2) cands.push({ w, i, level: 1 + Math.abs(t.k.length - k.length) / 10 });
			else if (allow) {
				// A typo in another form counts too: "inscrutible" for "inscrutability".
				const d = Math.min(...[k, ...forms].filter((f) => f.length >= 5 && Math.abs(f.length - t.k.length) <= allow).map((f) => editDistance(t.k, f, allow)), allow + 1);
				if (d <= allow) cands.push({ w, i, level: 2 + d });
			}
		});
	}
	// Each word you wrote goes to the saved word it fits best: "ephemerality" to "ephemerality", not "ephemeral".
	const doneWord = new Set<string>();
	const doneToken = new Set<number>();
	for (const c of cands.sort((a, b) => a.level - b.level)) {
		if (doneWord.has(c.w) || doneToken.has(c.i)) continue;
		doneWord.add(c.w);
		doneToken.add(c.i);
		out.push({ word: c.w, found: tokens[c.i].text, at: tokens[c.i].at });
	}
	return out
		.sort((a, b) => a.at - b.at)
		.slice(0, max)
		.map(({ word, found }) => ({ word, found }));
}

/**
 * The items you just added, found again after the files are read: a card by its front, a quote by its
 * text, a word by the word. Matched the way the files are read, so a card with marks in it is found too.
 */
export function findAdded<T extends { word: string; full?: string }>(items: T[], added: string[]): T[] {
	const key = (s: string) => oneLine(clozeFull(s)).split("::").join(":").replace(/\*\*|==/g, "").toLowerCase();
	const want = new Set(added.map(key));
	return items.filter((o) => want.has(key(o.full ?? o.word)));
}

const CLOZE = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

/** The line has a cloze in it: "{{c1::Paris}} is the capital of France." */
export function isCloze(line: string): boolean {
	return /\{\{c\d+::.+?\}\}/.test(line);
}

/** The sentence with every cloze filled in. */
export function clozeFull(line: string): string {
	return line.replace(CLOZE, (_m, _n: string, text: string) => text);
}

export interface ClozePart {
	/** 1 for c1, 2 for c2. */
	n: number;
	/** The sentence with this one hidden as "[…]" (or "[hint]") and the others shown. */
	cue: string;
	/** What is hidden. */
	answer: string;
}

/** One question for each cloze number, as Anki does: c1 and c2 are two questions, two c1 are one. */
export function clozeParts(line: string): ClozePart[] {
	const nums = [...new Set([...line.matchAll(CLOZE)].map((m) => Number(m[1])))].sort((a, b) => a - b);
	return nums.map((n) => {
		const answers: string[] = [];
		const cue = line.replace(CLOZE, (_m, k: string, text: string, hint?: string) => {
			if (Number(k) !== n) return text;
			answers.push(text);
			return hint ? `[${hint}]` : "[…]";
		});
		return { n, cue, answer: answers.join(", ") };
	});
}

/**
 * Hides the part from `from` to `to` as the next cloze: "Paris is" with "Paris" picked becomes
 * "{{c1::Paris}} is". Gives the new text and where the cursor goes, after the cloze.
 */
export function hideAsCloze(text: string, from: number, to: number): { text: string; at: number } {
	const n = Math.max(0, ...[...text.matchAll(CLOZE)].map((m) => Number(m[1]))) + 1;
	const part = text.slice(from, to);
	const open = `{{c${n}::`;
	const out = `${text.slice(0, from)}${open}${part}}}${text.slice(to)}`;
	// Nothing picked: the cursor goes inside, so you type what to hide.
	return { text: out, at: part ? from + open.length + part.length + 2 : from + open.length };
}

/** Cards.md with one cloze added, on its own line. */
export function appendCloze(text: string, sentence: string): string {
	const body = text.replace(/\s+$/, "");
	const last = body.split("\n").pop()?.trim() ?? "";
	const gap = !body ? "" : last.startsWith(">") || /^(—|– |-- |~ )/.test(last) ? "\n\n" : "\n";
	return `${body}${gap}${oneLine(sentence)}\n`;
}

/**
 * Cards.md with one card added: "Front :: Back" on its own line. Reversed, "Front ::: Back": it also asks
 * back to front, the same as the Spaced Repetition plugin.
 */
export function appendCard(text: string, front: string, back: string, reversed = false): string {
	const f = oneLine(front).split("::").join(":");
	const b = oneLine(back);
	const body = text.replace(/\s+$/, "");
	const last = body.split("\n").pop()?.trim() ?? "";
	// After a quote, a blank line, so the card is not read as part of it.
	const gap = !body ? "" : last.startsWith(">") || /^(—|– |-- |~ )/.test(last) ? "\n\n" : "\n";
	return `${body}${gap}${f} ${reversed ? ":::" : "::"} ${b}\n`;
}

/** Cards.md with one quote added: "> text" lines, then "— from" when it has one, with blank lines around. */
export function appendQuote(text: string, quote: string, from: string): string {
	const lines = quote
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter(Boolean)
		.map((l) => `> ${l}`);
	const src = oneLine(from).replace(/^[—–\-~ ]+/, "");
	const body = text.replace(/\s+$/, "");
	return `${body}${body ? "\n\n" : ""}${lines.join("\n")}${src ? `\n— ${src}` : ""}\n`;
}

/**
 * A meaning that only points to another word: "In a didactic manner." gives lead "In a didactic way" and
 * base "didactic". The same rule as Lookup.pointsTo in obsi-core, so the apps and here show the same.
 */
export function pointsTo(meaning: string): { lead: string; base: string } | null {
	const m = /^((?:in an? |the (?:state|quality|condition|fact) of being )([a-z][a-z'-]*)( manner| way| fashion)?)\s*([.;,].*)?$/i.exec(meaning.trim());
	if (!m) return null;
	// "In a pedagogical manner, like a pedagogue." points; "In a hurry, people forget." does not.
	if (m[4]?.startsWith(",") && !m[3]) return null;
	return { lead: m[1].replace(/ (manner|fashion)$/i, " way"), base: m[2] };
}

/** "In a didactic way" and "Instructive…" give "In a didactic way: instructive…". */
export function joinMeaning(lead: string, meaning: string): string {
	const m = meaning.trim();
	return m ? `${lead}: ${m.charAt(0).toLowerCase()}${m.slice(1)}` : lead;
}

/** A new word as the apps keep it (VocabWord in obsi-core): kind "" is a saved word. */
export function newWord(word: string, meaning: string, now: number): Record<string, unknown> {
	return { word: oneLine(word), status: "learning", context: "", source: "", sourceId: "", meaning: oneLine(meaning), addedAt: now, app: "Spaced Writing", at: now, gone: false, knewIt: 0, card: null, kind: "" };
}

/** One meaning from Datamuse: "n\t(uncountable) The state of…" becomes "The state of…". */
function cleanDef(d: string): string {
	return oneLine(d.includes("\t") ? d.slice(d.indexOf("\t") + 1) : d).replace(/^(\([^)]*\)\s*)+/, "");
}

function defsOf(w: { defs?: unknown } | null | undefined): string[] {
	return (Array.isArray(w?.defs) ? w.defs : []).filter((x): x is string => typeof x === "string" && !!x.trim()).map(cleanDef).filter(Boolean);
}

/** The first meaning from a Datamuse "md=d" answer. */
export function firstMeaning(json: unknown): string {
	const list = Array.isArray(json) ? (json as { defs?: unknown }[]) : [];
	for (const w of list) {
		const d = defsOf(w)[0];
		if (d) return d;
	}
	return "";
}

export interface DictWord {
	word: string;
	meaning: string;
}

/**
 * Words from a Datamuse "sp=…&md=df" answer, best first, each with its first meaning. Words with no
 * meaning are left out: they are mostly misspellings or rare forms.
 */
export function dictionaryWords(json: unknown): DictWord[] {
	const list = Array.isArray(json) ? (json as { word?: unknown; defs?: unknown }[]) : [];
	const out: DictWord[] = [];
	for (const w of list) {
		const word = typeof w?.word === "string" ? oneLine(w.word) : "";
		const meaning = defsOf(w)[0] ?? "";
		if (word && meaning && !out.some((o) => o.word.toLowerCase() === word.toLowerCase())) out.push({ word, meaning });
	}
	return out;
}
