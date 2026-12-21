// Your words: their other forms, what they mean in a few keys, word details from the dictionary, and your
// progress. No Obsidian parts, so it can be tested on its own.

/** More about a word, from the dictionary. Kept in data.json, so it shows offline too. */
export interface WordInfo {
	/** "noun", "adjective"… */
	pos?: string;
	/** "/dɪˈdæktɪk/". */
	phonetic?: string;
	/** A sentence that uses it. */
	example?: string;
	/** Words that mean about the same, best first. */
	synonyms?: string[];
	/** A plain meaning, for a word saved with none, or one that only points to another word. */
	meaning?: string;
	/** When it was looked up. */
	at: number;
	/** How it was looked up. Older ones took Datamuse's "means like" words as synonyms: those are not shown. */
	v?: number;
}

/** The look-up as it is now: synonyms only from the dictionary entry and Datamuse's real synonyms. */
export const WORD_INFO_V = 2;

/** The synonyms to show: none from an older look-up, which mixed in loose "means like" words. */
export function shownSynonyms(info: WordInfo | undefined): string[] {
	return info?.v === WORD_INFO_V ? (info.synonyms ?? []) : [];
}

/** A real English synonym: plain letters, not the word itself. "lectus" for "vitae" is caught by the source, not here. */
function okSynonym(s: string, word: string): boolean {
	const t = s.trim();
	return /^[A-Za-z][A-Za-z' -]*$/.test(t) && t.length <= 30 && t.toLowerCase() !== word.trim().toLowerCase();
}

const lower = (s: string) => s.toLowerCase().replace(/[’]/g, "'");

/**
 * The forms a word can take in a sentence: "didactic" gives "didactics", "didactically"…; "carry" gives
 * "carried", "carries"…; "ephemeral" gives "ephemerally". Only rules, no dictionary, so some are not real words.
 */
export function wordForms(word: string, back = true): Set<string> {
	const w = lower(word.trim());
	const out = new Set<string>([w]);
	if (w.length < 3 || /\s/.test(w)) return out;
	const vowel = (c: string) => "aeiou".includes(c);
	const last = w[w.length - 1];
	const cvc = w.length >= 3 && !vowel(w[w.length - 3]) && vowel(w[w.length - 2]) && !vowel(last) && !"wxy".includes(last);
	const add = (...xs: string[]) => xs.forEach((x) => out.add(x));
	if (last === "y" && !vowel(w[w.length - 2])) {
		const b = w.slice(0, -1);
		add(b + "ies", b + "ied", w + "ing", b + "ier", b + "iest", b + "ily", b + "iness");
	} else if (last === "e") {
		const b = w.slice(0, -1);
		add(w + "s", w + "d", b + "ing", w + "r", w + "st", w + "ly", w + "ness", b + "ity", b + "ation");
		// "gentle" to "gently".
		if (w.endsWith("le")) add(w.slice(0, -1) + "y");
	} else {
		const s = /(s|x|z|ch|sh)$/.test(w) ? "es" : "s";
		add(w + s, w + "ed", w + "ing", w + "er", w + "est", w + "ness", w + "ment", w + "ity");
		if (cvc) add(w + last + "ed", w + last + "ing", w + last + "er");
		add(/ic$/.test(w) ? w + "ally" : w + "ly");
		if (/ic$/.test(w)) add(w + "al", w + "s", w + "ism", w + "ist");
		if (/ous$/.test(w)) add(w + "ly", w + "ness");
		if (/al$/.test(w)) add(w + "ity", w + "ly", w + "ize", w + "ise");
	}
	// One family: "inscrutability" and "inscrutable", "emaciation" and "emaciate".
	const able = /^(.{3,})(a|i)bility$/.exec(w) ?? /^(.{3,})(a|i)ble$/.exec(w) ?? /^(.{3,})(a|i)bly$/.exec(w);
	if (able) add(...["bility", "ble", "bly"].map((x) => able[1] + able[2] + x));
	const ation = /^(.{3,})ation$/.exec(w);
	if (ation) add(ation[1] + "ate", ation[1] + "ated", ation[1] + "ates", ation[1] + "ating");
	// The way back too: "didactically" is used when you write "didactic", "obliquely" when you write "oblique".
	if (back && w.length >= 6) {
		const bases = /ically$/.test(w) ? [w.slice(0, -4), w.slice(0, -2)] : /ily$/.test(w) ? [w.slice(0, -3) + "y"] : /ly$/.test(w) ? [w.slice(0, -2)] : [];
		for (const b of bases) if (b.length >= 5) for (const f of wordForms(b, false)) out.add(f);
	}
	out.delete("");
	return out;
}

/** The core of a word, so "teaching", "teaches" and "teacher" all give "teach". At least 4 letters. */
export function stemOf(word: string): string {
	const w = lower(word).replace(/[^a-z']/g, "").replace(/'s$/, "");
	for (const suf of ["ingly", "edly", "ings", "ing", "ers", "ies", "ied", "est", "er", "ed", "es", "ly", "s"]) {
		if (w.endsWith(suf) && w.length - suf.length >= 4) {
			// "-ous", "-ness", "-is", "-us": that "s" is part of the word.
			if (suf === "s" && /(ous|ss|is|us)$/.test(w)) return w;
			const b = w.slice(0, -suf.length);
			// "carries" to "carry", "stopped" to "stop".
			if (suf === "ies" || suf === "ied") return b + "y";
			if ((suf === "ing" || suf === "ed") && b.length >= 5 && b[b.length - 1] === b[b.length - 2] && !"lsz".includes(b[b.length - 1])) return b.slice(0, -1);
			return b;
		}
	}
	return w;
}

/** True when `sentence` has `word` in it, in any form: "She capitulated" uses "capitulate". */
export function usesWord(sentence: string, word: string): boolean {
	const s = lower(sentence);
	const w = lower(word.trim());
	if (!w) return false;
	if (/\s/.test(w)) return s.includes(w);
	const forms = wordForms(w);
	// "macerate" and "macerated": the stems differ only by a last "e".
	const root = (x: string) => {
		const st = stemOf(x);
		return st.length >= 6 ? st.replace(/e$/, "") : st;
	};
	const stems = new Set([...forms].map(root));
	for (const m of s.matchAll(/[a-z][a-z'-]*/g)) {
		const t = m[0].replace(/'s$/, "");
		if (forms.has(t) || stems.has(root(t))) return true;
	}
	return false;
}

const STOP = new Set(
	"that this these those with without from into onto upon about above below which what when where while whose whom their there them they then than have having been being does done doing make made makes some something someone somebody anything thing things person people other others more most very much many such only also especially often usually used using uses manner state quality condition fact kind sort type part like just even ever each every both either neither shall should would could will your yours ones over under after before again same like within uncountable countable plural singular obsolete archaic informal formal rare dated figuratively".split(
		" ",
	),
);

/** The words in a meaning that say what it is about, as stems: "Intended to teach" gives "intend", "teach". */
export function meaningKeys(meaning: string): string[] {
	const out = new Set<string>();
	for (const m of lower(meaning).matchAll(/[a-z][a-z'-]*/g)) {
		const t = m[0].replace(/'s$/, "");
		if (t.length < 4 || STOP.has(t)) continue;
		out.add(stemOf(t));
	}
	return [...out];
}

/** Words too common to suggest for: "last week" should not show "ephemeral". */
const COMMON = new Set(
	"time times year years week day days thing things people person world life work works hand hands part parts place places case point group number fact home water room mother area money story month lot right study book eye job word words business issue side head house service friend father power hour game line end member law car city community name president team minute idea kid body information back parent face others level office door health person art war history party result change morning reason research girl boy guy moment air teacher force education good great small large little long short high last first next early young important public same able best better sure free real full open whole kind make made give take said tell think know want look find come came seem feel try leave call keep let begin show hear play run move live believe hold bring happen write provide sit stand lose pay meet include continue set learn lead understand watch follow stop create speak read allow spend grow offer remember love consider appear buy wait serve die send expect build stay fall reach kill remain suggest raise pass sell require report decide pull".split(
		" ",
	),
);

/**
 * For "Suggest my words": which of your words to show when you type a word. Each word is found by the
 * words in its meaning and by its synonyms. "teaching" finds "didactic" (meaning: "intended to teach").
 */
export function suggestIndex(words: { word: string; meaning: string; synonyms?: string[] }[]): Map<string, string[]> {
	const idx = new Map<string, string[]>();
	// Typing one of your words never suggests another one of them ("ephemeral" does not show "ephemerality").
	const mine = new Set(words.flatMap((w) => [...wordForms(w.word)].map(stemOf)));
	for (const w of words) {
		if (/\s/.test(w.word.trim())) continue;
		const own = new Set([...wordForms(w.word)].map(stemOf));
		const keys = new Set([...meaningKeys(w.meaning), ...(w.synonyms ?? []).filter((s) => !/\s/.test(s)).map(stemOf)]);
		for (const k of keys) {
			if (own.has(k) || mine.has(k)) continue;
			const list = idx.get(k) ?? [];
			if (!list.includes(w.word)) list.push(w.word);
			idx.set(k, list);
		}
	}
	return idx;
}

/** Your words that could go where you typed `typed`, at most `n`. Never the word itself. */
export function suggestFor(typed: string, idx: Map<string, string[]>, n = 3): string[] {
	if (typed.length < 4) return [];
	const t = lower(typed);
	if (COMMON.has(t)) return [];
	const st = stemOf(typed);
	// "arithmetic" does not show "arithmetical": the same word in another form teaches nothing.
	return (idx.get(st) ?? []).filter((w) => !wordForms(w).has(t) && !lower(w).startsWith(st) && !t.startsWith(stemOf(w))).slice(0, n);
}

/** "Teaching" and "didactic" give "Didactic": the first letter as you typed it. */
export function likeCase(typed: string, word: string): string {
	if (typed.length > 1 && typed === typed.toUpperCase()) return word.toUpperCase();
	return /^[A-Z]/.test(typed) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/**
 * Word details from a dictionaryapi.dev answer, and synonyms from a Datamuse "rel_syn=" answer (WordNet
 * synonyms). Not "ml=": that gives any word used near it, so a Latin word got lorem ipsum words.
 */
export function parseWordInfo(dict: unknown, like: unknown, now: number, word = ""): WordInfo {
	const info: WordInfo = { at: now, v: WORD_INFO_V };
	const entries = Array.isArray(dict) ? (dict as { phonetic?: unknown; phonetics?: { text?: unknown }[]; meanings?: { partOfSpeech?: unknown; definitions?: { definition?: unknown; example?: unknown }[]; synonyms?: unknown[] }[] }[]) : [];
	const syn: string[] = [];
	for (const e of entries) {
		if (!info.phonetic) {
			const p = typeof e.phonetic === "string" ? e.phonetic : (e.phonetics ?? []).map((x) => x?.text).find((x): x is string => typeof x === "string" && !!x);
			if (p) info.phonetic = p;
		}
		for (const m of e.meanings ?? []) {
			if (typeof m.partOfSpeech === "string" && !(info.pos ?? "").split(", ").includes(m.partOfSpeech)) info.pos = info.pos ? `${info.pos}, ${m.partOfSpeech}` : m.partOfSpeech;
			for (const d of m.definitions ?? []) {
				if (!info.meaning && typeof d.definition === "string" && d.definition.trim()) info.meaning = d.definition.trim();
				if (!info.example && typeof d.example === "string" && d.example.trim()) info.example = d.example.trim();
			}
			for (const s of m.synonyms ?? []) if (typeof s === "string") syn.push(s);
		}
	}
	for (const w of Array.isArray(like) ? (like as { word?: unknown; score?: unknown }[]) : []) if (typeof w?.word === "string") syn.push(w.word);
	const seen = new Set<string>();
	info.synonyms = syn.filter((s) => okSynonym(s, word) && !seen.has(s.toLowerCase()) && !!seen.add(s.toLowerCase())).slice(0, 12);
	return info;
}

/** A date as "2026-12-07", in local time. */
export function dayKey(t: number): string {
	const d = new Date(t);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Days in a row with a review, up to today. Today with no review yet does not break it. */
export function streak(days: string[], now: number): number {
	const have = new Set(days);
	const d = new Date(now);
	if (!have.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
	let n = 0;
	while (have.has(dayKey(d.getTime()))) {
		n++;
		d.setDate(d.getDate() - 1);
	}
	return n;
}

/** The review days with today added, at most a year of them. */
export function addDay(days: string[], now: number): string[] {
	const k = dayKey(now);
	return days.includes(k) ? days : [...days, k].slice(-400);
}

/** A word counts as known once it stays in mind for 3 weeks or more, or you said you know it. */
export const KNOWN_DAYS = 21;

export type WordStatus = "new" | "learning" | "known";

export function wordStatus(card: { stability?: number; lastAt?: number } | undefined, known: boolean): WordStatus {
	if (known) return "known";
	if (!card || !card.lastAt) return "new";
	return (card.stability ?? 0) >= KNOWN_DAYS ? "known" : "learning";
}

export interface WordStats {
	total: number;
	fresh: number;
	learning: number;
	known: number;
	/** Words checked today. */
	today: number;
	streak: number;
}

export function wordStats(list: { status: WordStatus; lastAt: number }[], days: string[], now: number): WordStats {
	const start = new Date(now);
	start.setHours(0, 0, 0, 0);
	return {
		total: list.length,
		fresh: list.filter((w) => w.status === "new").length,
		learning: list.filter((w) => w.status === "learning").length,
		known: list.filter((w) => w.status === "known").length,
		today: list.filter((w) => w.lastAt >= start.getTime()).length,
		streak: streak(days, now),
	};
}
