// Word notes: one note per saved word, written once by AI (the heavy AI when it is set up), with every
// real meaning, how the word is used, common mistakes, close words and roots. Alt+K and Explain the
// word read it back as the reference, so nothing has to be looked up again.
import { meaningKeys } from "./words";

export interface WordNote {
	pos: string;
	say: string;
	/** from: the number of the dictionary meaning it is, or 0 when AI wrote it from what it knows. */
	meanings: { pos: string; def: string; example: string; from: number }[];
	use: string[];
	mistakes: string[];
	like: { word: string; diff: string }[];
	roots: string;
	/** The roots are from the dictionary, not only from AI. */
	rootsFromDict: boolean;
	examples: string[];
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const strs = (v: unknown, max: number, n: number) => (Array.isArray(v) ? v.map((x) => str(x, n)).filter(Boolean).slice(0, max) : []);

/** AI's answer, made safe. Null when it cannot be read or has no meaning. */
export function parseWordNote(text: string): WordNote | null {
	const m = /\{[\s\S]*\}/.exec(text);
	if (!m) return null;
	let j: Record<string, unknown>;
	try {
		j = JSON.parse(m[0]) as Record<string, unknown>;
	} catch {
		return null;
	}
	const meanings = (Array.isArray(j.meanings) ? (j.meanings as Record<string, unknown>[]) : [])
		.map((x) => ({ pos: str(x?.pos, 30), def: str(x?.def, 300), example: str(x?.example, 200), from: typeof x?.from === "number" && x.from > 0 ? Math.floor(x.from) : 0 }))
		.filter((x) => x.def)
		.slice(0, 8);
	if (!meanings.length) return null;
	const like = (Array.isArray(j.like) ? (j.like as Record<string, unknown>[]) : [])
		.map((x) => ({ word: str(x?.word, 40), diff: str(x?.diff, 200) }))
		.filter((x) => x.word)
		.slice(0, 6);
	return {
		pos: str(j.pos, 60),
		say: str(j.say, 60),
		meanings,
		use: strs(j.use, 6, 240),
		mistakes: strs(j.mistakes, 5, 240),
		like,
		roots: str(j.roots, 400),
		rootsFromDict: j.rootsFrom === "dictionary",
		examples: strs(j.examples, 5, 220),
	};
}

/** A file name for a word: no characters a file name cannot have. */
export function wordFileName(word: string): string {
	return (
		word
			.trim()
			.replace(/[\\/:*?"<>|#^[\]]/g, "")
			.replace(/\s+/g, " ")
			.slice(0, 80) || "word"
	);
}

const yamlText = (s: string) => (/^[\w .,'()-]*$/.test(s) && s.trim() === s && s ? s : JSON.stringify(s));

/** Where a word's page is on Wiktionary. */
export function wiktionaryUrl(word: string): string {
	return `https://en.wiktionary.org/wiki/${encodeURIComponent(word.trim().replace(/\s+/g, "_"))}`;
}

/**
 * The note, in plain Markdown with Obsidian properties and a callout for your own meaning. Each meaning
 * says where it is from: the dictionary ([^dict], with a link), or AI ([^ai]). `dict` is the dictionary
 * page, when the dictionary had the word.
 */
/** The tag on every note AI writes. */
export const AI_TAG = "ai-made";

export function wordNoteText(word: string, mine: string, n: WordNote, date: string, model: string, dict?: string): string {
	const mark = (fromDict: boolean) => (fromDict && dict ? " [^dict]" : " [^ai]");
	// ai-made: every note AI writes carries it, so you can find or filter out AI notes (tag:#ai-made).
	const out: string[] = ["---", "tags:", "  - vocab", `  - ${AI_TAG}`, `word: ${yamlText(word)}`];
	if (n.pos) out.push(`pos: ${yamlText(n.pos)}`);
	if (n.say) out.push(`say: ${yamlText(n.say)}`);
	out.push(`dateCreated: ${date}`, `madeBy: ${yamlText(model)}`, "---", "");
	if (mine) out.push("> [!abstract] The meaning you are learning", `> ${mine.replace(/\n+/g, " ")}`, "");
	out.push("## Meanings", "");
	n.meanings.forEach((m, i) => {
		out.push(`${i + 1}. ${m.pos ? `*${m.pos}*: ` : ""}${m.def}${mark(m.from > 0)}`);
		if (m.example) out.push(`    - "${m.example}"`);
	});
	const list = (head: string, items: string[]) => {
		if (!items.length) return;
		out.push("", `## ${head}`, "", ...items.map((x) => `- ${x}`));
	};
	list("How to use it", n.use);
	list("Common mistakes", n.mistakes);
	list(
		"Close words",
		n.like.map((l) => `**${l.word}**${l.diff ? `: ${l.diff}` : ""}`),
	);
	if (n.roots) out.push("", "## Roots", "", n.roots + mark(n.rootsFromDict));
	list("Examples", n.examples);
	out.push("", "## Sources", "");
	if (dict) out.push(`[^dict]: From the dictionary: [Wiktionary, "${word}"](${dict}), read through dictionaryapi.dev on ${date}. AI may have put it in plainer words. The example under each meaning is from AI.`);
	out.push(
		`[^ai]: Written by AI (${model}) on ${date}, from what it knows, not from a source it can point to. How to use it, Common mistakes, Close words and Examples are all from AI. Check anything that matters.`,
	);
	return out.join("\n") + "\n";
}

/** Read back from a word note: its meanings and how to use it, short, for AI to check your words with. */
export function wordNoteReference(text: string): string[] {
	const out: string[] = [];
	let part = "";
	for (const line of text.split("\n")) {
		const h = /^##\s+(.+?)\s*$/.exec(line);
		if (h) {
			part = h[1].toLowerCase();
			continue;
		}
		if (part === "meanings") {
			const m = /^\d+\.\s+(.+)$/.exec(line);
			if (m) out.push(m[1].replace(/\*/g, "").replace(/\s*\[\^\w+\]/g, ""));
		} else if (part === "how to use it") {
			const m = /^-\s+(.+)$/.exec(line);
			if (m && out.filter((x) => x.startsWith("use: ")).length < 2) out.push("use: " + m[1].replace(/\*/g, "").replace(/\s*\[\^\w+\]/g, ""));
		} else if (part === "common mistakes") {
			// "Saying he capitulated his position: say he gave up his position": the fix AI should give.
			const m = /^-\s+(.+)$/.exec(line);
			if (m && out.filter((x) => x.startsWith("mistake: ")).length < 3) out.push("mistake: " + m[1].replace(/\*/g, "").replace(/\s*\[\^\w+\]/g, ""));
		}
	}
	return out.slice(0, 13);
}

export const WORD_NOTE_SYSTEM =
	"You write a reference entry for an English word, for a learner who wants to really understand it and use it well. " +
	"Be accurate: only real, established meanings, the way a good dictionary has them. Plain English, short sentences. " +
	"pos: its parts of speech, like adjective, noun. say: how to say it, in IPA. " +
	"meanings: every common real meaning, most used first, up to 8. Each: pos, def (one clear sentence), example (one natural sentence using the word in that meaning). " +
	"use: up to 5 points on how it is used: the grammar it takes, the prepositions and words it goes with, its tone (formal, old, literary), and fixed phrases (like a cardinal sin). " +
	"mistakes: up to 4 mistakes learners really make with it, each with the right way. Fewer is fine: never a made-up form no one writes. " +
	"like: up to 5 close words, each with how it differs (diff). " +
	"roots: where it comes from, in one or two sentences, and how that helps to remember it. " +
	"examples: 3 more natural sentences, each using the word well. " +
	"The meaning they are learning may be given: include it, but list the other real meanings too. " +
	"Dictionary meanings may be given, numbered, from Wiktionary. Use them: they are the source. For each meaning you write, from is the number of the dictionary meaning it is (you may say it in plainer words), or 0 when it is not in the dictionary list and comes from what you know. Never give a number for a meaning that is not that dictionary meaning. " +
	'rootsFrom: "dictionary" when the roots come from the dictionary origin given, else "ai". ' +
	'Answer with JSON only: {"pos":"","say":"","meanings":[{"pos":"","def":"","example":"","from":0}],"use":[""],"mistakes":[""],"like":[{"word":"","diff":""}],"roots":"","rootsFrom":"ai","examples":[""]}';

/** What a word card shows from a word note. */
export interface WordCard {
	pos: string;
	say: string;
	/** The meaning you are learning, from the callout. */
	mine: string;
	meanings: { pos: string; def: string; example: string }[];
	like: { word: string; diff: string }[];
}

/** A front matter value: plain, or in quotes. */
function fmValue(v: string): string {
	const t = v.trim();
	if (/^".*"$/.test(t)) {
		try {
			return String(JSON.parse(t));
		} catch {
			return t.slice(1, -1);
		}
	}
	return /^'.*'$/.test(t) ? t.slice(1, -1).replace(/''/g, "'") : t;
}

const noMarks = (s: string) => s.replace(/\s*\[\^[\w-]+\]/g, "").replace(/\*\*?([^*]+)\*\*?/g, "$1").trim();

/** Reads a word note back for the card: pos and say, your meaning, its meanings and its close words. */
export function readWordNote(text: string): WordCard {
	const out: WordCard = { pos: "", say: "", mine: "", meanings: [], like: [] };
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	let i = 0;
	if (lines[0]?.trim() === "---") {
		for (i = 1; i < lines.length && lines[i].trim() !== "---"; i++) {
			const m = /^(pos|say):\s*(.*)$/.exec(lines[i]);
			if (m) out[m[1] as "pos" | "say"] = fmValue(m[2]);
		}
		i++;
	}
	let part = "";
	let callout = false;
	for (; i < lines.length; i++) {
		const line = lines[i];
		const h = /^##\s+(.+?)\s*$/.exec(line);
		if (h) {
			part = h[1].toLowerCase();
			callout = false;
			continue;
		}
		if (!part) {
			// The first callout: "> [!abstract] The meaning you are learning", then its text.
			if (/^>\s*\[!/.test(line)) callout = !out.mine;
			else if (callout && line.startsWith(">")) out.mine = (out.mine + " " + line.replace(/^>\s?/, "")).trim();
			else callout = false;
			continue;
		}
		if (part === "meanings") {
			const m = /^\d+\.\s+(.+)$/.exec(line);
			if (m) {
				const pm = /^\*([^*]+)\*:\s*(.+)$/.exec(m[1]);
				out.meanings.push({ pos: pm ? pm[1].trim() : "", def: noMarks(pm ? pm[2] : m[1]), example: "" });
				continue;
			}
			const ex = /^\s+[-*]\s+"?(.+?)"?\s*$/.exec(line);
			const last = out.meanings[out.meanings.length - 1];
			if (ex && last && !last.example) last.example = noMarks(ex[1]);
		} else if (part === "close words") {
			const m = /^[-*]\s+(?:\*\*([^*]+)\*\*|([^:]+?))\s*(?::\s*(.*))?$/.exec(line);
			if (m) out.like.push({ word: (m[1] ?? m[2] ?? "").trim(), diff: noMarks(m[3] ?? "") });
		}
	}
	return out;
}

/**
 * Which of the note's meanings fits the sentence the word was in: the one with the most of its key words
 * in the sentence. -1 when none has any.
 */
export function pickMeaning(meanings: { def: string }[], context: string, word: string): number {
	const own = new Set(meaningKeys(word));
	const here = new Set(meaningKeys(context).filter((k) => !own.has(k)));
	let best = -1;
	let top = 0;
	meanings.forEach((m, i) => {
		const n = meaningKeys(m.def).filter((k) => here.has(k)).length;
		if (n > top) {
			top = n;
			best = i;
		}
	});
	return best;
}
