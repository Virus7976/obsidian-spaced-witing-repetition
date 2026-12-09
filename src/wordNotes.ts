// Word notes: one note per saved word, written once by AI (the heavy AI when it is set up), with every
// real meaning, how the word is used, common mistakes, close words and roots. Alt+K and Explain the
// word read it back as the reference, so nothing has to be looked up again.

export interface WordNote {
	pos: string;
	say: string;
	meanings: { pos: string; def: string; example: string }[];
	use: string[];
	mistakes: string[];
	like: { word: string; diff: string }[];
	roots: string;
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
		.map((x) => ({ pos: str(x?.pos, 30), def: str(x?.def, 300), example: str(x?.example, 200) }))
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

/** The note, in plain Markdown with Obsidian properties and a callout for your own meaning. */
export function wordNoteText(word: string, mine: string, n: WordNote, date: string, model: string): string {
	const out: string[] = ["---", "tags:", "  - vocab", `word: ${yamlText(word)}`];
	if (n.pos) out.push(`pos: ${yamlText(n.pos)}`);
	if (n.say) out.push(`say: ${yamlText(n.say)}`);
	out.push(`dateCreated: ${date}`, `madeBy: ${yamlText(model)}`, "---", "");
	if (mine) out.push("> [!abstract] The meaning you are learning", `> ${mine.replace(/\n+/g, " ")}`, "");
	out.push("## Meanings", "");
	n.meanings.forEach((m, i) => {
		out.push(`${i + 1}. ${m.pos ? `*${m.pos}*: ` : ""}${m.def}`);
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
	if (n.roots) out.push("", "## Roots", "", n.roots);
	list("Examples", n.examples);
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
			if (m) out.push(m[1].replace(/\*/g, ""));
		} else if (part === "how to use it") {
			const m = /^-\s+(.+)$/.exec(line);
			if (m && out.filter((x) => x.startsWith("use: ")).length < 2) out.push("use: " + m[1].replace(/\*/g, ""));
		}
	}
	return out.slice(0, 10);
}

export const WORD_NOTE_SYSTEM =
	"You write a reference entry for an English word, for a learner who wants to really understand it and use it well. " +
	"Be accurate: only real, established meanings, the way a good dictionary has them. Plain English, short sentences. " +
	"pos: its parts of speech, like adjective, noun. say: how to say it, in IPA. " +
	"meanings: every common real meaning, most used first, up to 8. Each: pos, def (one clear sentence), example (one natural sentence using the word in that meaning). " +
	"use: up to 5 points on how it is used: the grammar it takes, the prepositions and words it goes with, its tone (formal, old, literary), and fixed phrases (like a cardinal sin). " +
	"mistakes: up to 4 mistakes learners make with it, each with the right way. " +
	"like: up to 5 close words, each with how it differs (diff). " +
	"roots: where it comes from, in one or two sentences, and how that helps to remember it. " +
	"examples: 3 more natural sentences, each using the word well. " +
	"The meaning they are learning may be given: include it, but list the other real meanings too. " +
	'Answer with JSON only: {"pos":"","say":"","meanings":[{"pos":"","def":"","example":""}],"use":[""],"mistakes":[""],"like":[{"word":"","diff":""}],"roots":"","examples":[""]}';
