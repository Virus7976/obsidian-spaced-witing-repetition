// Small text helpers. No Obsidian parts, so they can be tested on their own.

/** A short, stable id for a text (two 32-bit FNV-style hashes). */
export function hashId(text: string): string {
	let a = 0x811c9dc5;
	let b = 0x01000193 ^ text.length;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		a = Math.imul(a ^ c, 0x01000193) >>> 0;
		b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
		b ^= b >>> 15;
	}
	return a.toString(36) + b.toString(36);
}

/** The note's own words: no front matter, no comments. */
export function noteBody(md: string): string {
	return md
		.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(\r?\n|$)/, "")
		.replace(/%%[\s\S]*?%%/g, "")
		.replace(/<!--[\s\S]*?-->/g, "")
		.trim();
}

/**
 * The note made short for AI: no images, links as plain words, less space. Cut at `max` letters,
 * at the end of a sentence when it can be.
 */
export function forAi(md: string, max: number): string {
	const flat = noteBody(md)
		.replace(/!\[\[[^\]]*\]\]/g, "")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
		.replace(/\[\[([^\]]*)\]\]/g, "$1")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/[ \t]+/g, " ")
		.replace(/\n{2,}/g, "\n")
		.trim();
	return cut(flat, max);
}

/** The note as plain words for the apps: no properties, links or marks, at most `max` letters. */
export function plainText(md: string, max: number): string {
	const flat = forAi(md, 100000)
		.replace(/^#{1,6}\s+/gm, "")
		.replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[.\]\s+)?/gm, "")
		.replace(/^\s*>\s?(?:\[![^\]]*\][+-]?\s*)?/gm, "")
		.replace(/(\*\*|__|==|~~|`)/g, "")
		.replace(/(^|\W)[*_]([^*_\n]+)[*_](?=\W|$)/g, "$1$2")
		.replace(/(^|\s)#([\w/-]+)/g, "$1$2")
		.replace(/\s+/g, " ")
		.trim();
	return cut(flat, max - 1);
}

/** At most `max` letters, cut at a sentence or word end, with "…" when cut. */
export function cut(text: string, max: number): string {
	if (text.length <= max) return text;
	const part = text.slice(0, max);
	const dot = Math.max(part.lastIndexOf(". "), part.lastIndexOf(".\n"));
	const at = dot > max * 0.6 ? dot + 1 : part.lastIndexOf(" ") > max * 0.6 ? part.lastIndexOf(" ") : max;
	return part.slice(0, at).trimEnd() + "…";
}

/** "1 topic", "3 topics". */
export function plural(n: number, word: string): string {
	return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The question as it goes into your note: a callout with the question, and a link to the topic under it. */
export function questionBlock(prompt: string, topicLink: string): string {
	return `> [!question] ${prompt.replace(/\s+/g, " ").trim()}\n> ${topicLink}\n\n`;
}

/**
 * What you wrote under a question: the lines after the last block that starts with marker, up to the
 * next question block or the end. "" when the block is not there.
 */
export function answerRegion(text: string, marker: string): string {
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	let at = -1;
	for (let i = lines.length - 1; i >= 0; i--) {
		if (lines[i].trimEnd() === marker.trimEnd()) {
			at = i;
			break;
		}
	}
	if (at < 0) return "";
	let i = at + 1;
	while (i < lines.length && lines[i].startsWith(">")) i++;
	const out: string[] = [];
	for (; i < lines.length; i++) {
		if (lines[i].startsWith("> [!question]")) break;
		out.push(lines[i]);
	}
	return out.join("\n").trim();
}

/** The note without the last question block that starts with marker, when nothing was written under it. */
export function removeEmptyBlock(text: string, marker: string): string {
	if (answerRegion(text, marker)) return text;
	const at = text.lastIndexOf(marker);
	if (at < 0) return text;
	const lines = text.slice(at).split("\n");
	let i = 0;
	while (i < lines.length && lines[i].startsWith(">")) i++;
	const rest = lines.slice(i).join("\n").replace(/^\s+/, "");
	const before = text.slice(0, at).replace(/\s+$/, "");
	return before + (rest ? "\n\n" + rest : before ? "\n" : "");
}

/** A file name with no letters that are not allowed in a file name. */
export function safeName(name: string): string {
	return (
		name
			.replace(/[\\/:*?"<>|#^[\]]/g, "-")
			.replace(/\s+/g, " ")
			.trim() || "Untitled"
	);
}

/** The line of the first heading that has name in it (any case). -1 when there is none. */
export function headingLine(lines: string[], name: string): number {
	const n = name.toLowerCase().trim();
	return lines.findIndex(
		(l) =>
			/^#{1,6}\s/.test(l) &&
			l
				.replace(/^#+\s*/, "")
				.toLowerCase()
				.includes(n),
	);
}

/**
 * The headings that split a note into parts: the top level with two or more headings. A part with two
 * or more smaller headings that hold text splits again: each of those is a part, and the part itself
 * keeps only the text above them (when it has some). Empty when there is no such level, so the note is
 * one part. With `text` (the line numbers that hold text, not headings), a heading with nothing under
 * it is left out.
 */
export function splitHeadings(heads: { heading: string; level: number; line?: number }[], text?: number[]): string[] {
	type H = (typeof heads)[number];
	// Text from the heading to the next heading at [upTo] level or higher (any heading when upTo is 6).
	const hasText = (i: number, upTo: number) => {
		const h = heads[i];
		if (!text || h.line === undefined) return true;
		const start = h.line;
		const end = heads.slice(i + 1).find((n) => n.line !== undefined && n.level <= upTo)?.line ?? Infinity;
		return text.some((x) => x > start && x < end);
	};
	const kids = (i: number): number[] => {
		const out: number[] = [];
		for (let k = i + 1; k < heads.length && heads[k].level > heads[i].level; k++) out.push(k);
		const top = Math.min(...out.map((k) => heads[k].level));
		return out.filter((k) => heads[k].level === top && heads[k].heading.trim() && hasText(k, heads[k].level));
	};
	const expand = (i: number): H[] => {
		const sub = kids(i);
		if (sub.length < 2) return [heads[i]];
		return [...(hasText(i, 6) ? [heads[i]] : []), ...sub.flatMap(expand)];
	};
	for (let l = 1; l <= 6; l++) {
		const at = heads.map((h, i) => i).filter((i) => heads[i].level === l && heads[i].heading.trim());
		if (at.length < 2) continue;
		return [...new Set(at.filter((i) => hasText(i, l)).flatMap(expand).map((h) => h.heading.trim()))];
	}
	return [];
}

/**
 * The pictures a note shows, as written: "Heart.png" for ![[Heart.png|200]], the path for ![alt](path).
 * Picture files only, each once, at most [max]. With [drawings], Excalidraw drawings too ("Heart.excalidraw").
 */
export function imageEmbeds(md: string, max = 6, drawings = false): string[] {
	const out: string[] = [];
	const re = /!\[\[([^\]|#^]+)[^\]]*\]\]|!\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)[^)]*\)/g;
	for (const m of md.matchAll(re)) {
		const target = (m[1] ?? m[2]?.replace(/^<|>$/g, "") ?? "").trim();
		const file = target.replace(/[?#].*$/, "");
		const picture = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(file) || (drawings && /\.excalidraw(\.md)?$/i.test(file));
		if (!picture || out.includes(target)) continue;
		out.push(target);
		if (out.length >= max) break;
	}
	return out;
}

/**
 * What is under the heading with name in it, up to the next heading of the same level or higher. When it
 * splits again into smaller parts (two or more smaller headings with text, as in splitHeadings), only
 * its own text above them.
 */
export function sectionUnder(text: string, name: string): string {
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	const at = headingLine(lines, name);
	if (at < 0) return "";
	const level = /^#+/.exec(lines[at])?.[0].length ?? 1;
	const out: string[] = [];
	for (const l of lines.slice(at + 1)) {
		const h = /^(#{1,6})\s/.exec(l);
		if (h && h[1].length <= level) break;
		out.push(l);
	}
	const heads = out.map((l, i) => ({ i, m: /^(#{1,6})(?:\s+(.*))?$/.exec(l) })).filter((h) => h.m);
	const top = Math.min(...heads.map((h) => h.m![1].length));
	const kids = heads.filter((h, n) => {
		if (h.m![1].length !== top || !(h.m![2] ?? "").trim()) return false;
		const end = heads.slice(n + 1).find((x) => x.m![1].length <= top)?.i ?? out.length;
		return out.slice(h.i + 1, end).some((l) => l.trim() && !/^#{1,6}(\s|$)/.test(l));
	});
	return (kids.length >= 2 ? out.slice(0, heads[0].i) : out).join("\n").trim();
}

/** The example note's file name, and the topic it is about: its rows say "Heart: Valves", with an example mark. */
export const EXAMPLE_NOTE = "Spaced Writing example";
export const EXAMPLE_TOPIC = "Heart";

/** The example topic note: made from your tag and settings, to show how a note is written. */
export function exampleNote(tag: string, split: boolean): string {
	const how = split
		? `> Each \`##\` heading below is its own topic. In the side bar they show as "Heart: Chambers", "Heart: Valves" and "Heart: Blood flow", with a small cap that marks the example. You write about one part at a time.`
		: "> The whole note is one topic. (Turn on Settings → Topics → Each heading is its own topic to learn it one part at a time.)";
	return [
		"---",
		`tags: [${tag}]`,
		"---",
		"> [!tip] An example from Spaced Writing: the heart",
		`> The tag #${tag} makes this note a topic. Write the facts here, in your own words, once.`,
		how,
		"> Then click Start writing. Write what you remember in another note, and check it against this one.",
		"> Delete this note when you are done with it.",
		"",
		"## Chambers",
		"The heart has four chambers. The two atria on top take blood in. The two ventricles below push blood out.",
		"",
		"## Valves",
		"Four valves keep blood moving one way. They close behind the blood, so it cannot flow back.",
		"",
		"## Blood flow",
		"Body → right atrium → right ventricle → lungs → left atrium → left ventricle → body.",
		"",
	].join("\n");
}

/** The Templater template for a topic note: your tag, and empty headings to fill in when notes are split by heading. */
export function templateNote(tag: string, split: boolean): string {
	const top = ["---", `tags: [${tag}]`, "---", ""];
	if (!split) return [...top, "<% tp.file.cursor(1) %>", ""].join("\n");
	return [...top, "## <% tp.file.cursor(1) %>", "", "", "## <% tp.file.cursor(2) %>", "", "", "## <% tp.file.cursor(3) %>", "", ""].join("\n");
}

/**
 * A template's text for a note, without Templater: {{title}}, {{date}} and {{time}} filled in, like the core
 * Templates plugin, and Templater's <% … %> parts taken out.
 */
export function fillTemplate(text: string, title: string, date: string, time: string): string {
	return text
		.replace(/<%[\s\S]*?%>/g, "")
		.replace(/\{\{\s*title\s*\}\}/gi, title)
		.replace(/\{\{\s*date\s*\}\}/gi, date)
		.replace(/\{\{\s*time\s*\}\}/gi, time);
}

const SKIP_WORDS = new Set(
	"that this with from they them their there have been were what when which about into your than then also only just more most some such very will would could should does each".split(" "),
);

/** The words that say what a text is about: 4 letters or more, lower case, without common small words. */
function keyWords(text: string): Set<string> {
	return new Set((text.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).filter((w) => !SKIP_WORDS.has(w)));
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Every word of the part's name is in the heading: "Heart Chambers" names the part "Chambers". */
function namesPart(h: string, part: string | undefined): boolean {
	if (part === undefined) return false;
	const p = norm(part);
	if (!p) return false;
	if (p === h) return true;
	const words = new Set(h.split(" "));
	return p.split(" ").every((w) => words.has(w));
}

/**
 * A heading named like a file ("2026-12-09_school_Heart-valves_v1") read as words: "heart valves". The
 * note's names: its title ("Circulatory System") and its file's name ("Heart").
 */
function headingWords(heading: string): string {
	return /[_]|^\d{4}-\d{2}-\d{2}|v\d+$/i.test(heading.trim()) ? norm(cleanName(heading.trim())) : "";
}
function noteNames(t: { title: string; file?: string }): string[] {
	return [norm(t.title.split(": ")[0]), t.file ? norm(cleanName(t.file)) : ""].filter(Boolean);
}
/** The heading names the note: its name, or its name and more words ("heart valves" for "Heart"). */
function namesNote(h: string, t: { title: string; file?: string }): boolean {
	if (!h) return false;
	const words = new Set(h.split(" "));
	return noteNames(t).some((n) => n === h || n.split(" ").every((w) => words.has(w)));
}

/** The note and part a heading links to: "## [[Heart#Valves|my words]]" is Heart, Valves. */
export function headingLink(heading: string): { file: string; part: string } | null {
	const m = /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|[^\]]*)?\]\]/.exec(heading);
	// A Markdown link, when the vault writes links that way: "## [Valves](Notes/Heart.md#Valves)".
	const md = m ? null : /\[[^\]]*\]\(\s*<?([^)#>]+?)(?:#([^)>]+))?>?\s*\)/.exec(heading);
	const hit = m ?? md;
	if (!hit) return null;
	const dec = (s: string) => {
		try {
			return md ? decodeURIComponent(s) : s;
		} catch {
			return s;
		}
	};
	const file = dec(hit[1]).trim().split("/").pop() ?? "";
	return file ? { file: file.replace(/\.md$/i, ""), part: dec(hit[2] ?? "").trim() } : null;
}

/** Fewest words a citation heading needs before it can name a quote by its first words alone. */
const CITE_MIN_WORDS = 4;

/**
 * A citation heading names a quote or highlight from the Obsi apps by its first words and "…" (see firstWords in
 * cite.ts). It fits when the quote's words start with the heading's words. Four words at least, so a short heading
 * ("The heart") never fits every quote that happens to start the same way.
 */
function citesQuote(h: string, quote: string): boolean {
	const words = h.split(" ").filter(Boolean);
	if (words.length < CITE_MIN_WORDS) return false;
	const q = norm(quote).split(" ");
	return q.length >= words.length && words.every((w, i) => q[i] === w);
}

/** Does this heading name the topic: its part, its whole title, or its note's name? `obsi`: a quote or word from the apps. */
export function headingFits(heading: string, t: { title: string; part?: string; file?: string; obsi?: boolean }): boolean {
	const h = norm(heading);
	const hw = headingWords(heading);
	const linked = headingLink(heading);
	if (linked && t.file !== undefined && norm(t.file) === norm(linked.file)) return linked.part ? norm(t.part ?? "") === norm(linked.part) : true;
	if (!h) return false;
	if (norm(t.title) === h || namesPart(h, t.part) || namesPart(hw, t.part) || norm(t.title.split(": ")[0]) === h || namesNote(hw, t)) return true;
	return !!t.obsi && citesQuote(h, t.title);
}

/**
 * Which topic what you wrote is about, from the heading above it only. A heading with a part's name in it
 * ("Chambers", "Heart Chambers") or a whole title ("Heart: Chambers") is that part; your own notes before
 * the example note. A heading with a note's name ("Heart") is the part of that note that shares the most
 * words with what you wrote. No heading, or one that names no topic: null, so a sentence that only uses a
 * word from a topic ("atrium") is not checked as that topic.
 */
export function topicFor(paragraph: string, heading: string, topics: { id: string; title: string; part?: string; text: string; example?: boolean; file?: string }[]): string | null {
	const h = norm(heading);
	if (!h) return null;
	// A link in the heading ([[Heart#Valves]]) says the topic for sure: no guessing.
	const linked = headingLink(heading);
	if (linked) {
		const hit = topics.find((t) => t.file !== undefined && norm(t.file) === norm(linked.file) && (linked.part ? norm(t.part ?? "") === norm(linked.part) : t.part === undefined));
		if (hit) return hit.id;
	}
	const mine = keyWords(paragraph);
	// A heading named like a file: "2026-12-09_school_Heart-valves_v1" is "heart valves".
	const hw = headingWords(heading);
	const hits = topics.filter((t) => norm(t.title) === h || namesPart(h, t.part) || namesPart(hw, t.part));
	const own = hits.filter((t) => !t.example);
	const pool = own.length ? own : hits;
	const byName = pool.length ? pool : topics.filter((t) => norm(t.title.split(": ")[0]) === h || namesNote(hw, t));
	const ownNote = byName.filter((t) => !t.example);
	const inNote = ownNote.length ? ownNote : byName;
	// The heading's other words ("valves" in "heart valves"): the part whose name has them comes first.
	const extra = hw ? [...keyWords(hw)] : [];
	if (!inNote.length) return null;
	let best = inNote[0].id;
	let top = -1;
	for (const t of inNote) {
		const name = keyWords(t.part ?? t.title);
		const body = keyWords(t.text);
		// The heading said it exactly, or it names more of the part: that one first. Then shared words.
		let score = norm(t.title) === h || (t.part !== undefined && norm(t.part) === h) ? 1000 : namesPart(h, t.part) ? 100 * norm(t.part ?? "").split(" ").length : 0;
		for (const w of mine) score += (name.has(w) ? 2 : 0) + (body.has(w) ? 1 : 0);
		for (const w of extra) if (!noteNames(t).some((n) => keyWords(n).has(w))) score += name.has(w) ? 20 : body.has(w) ? 3 : 0;
		if (score > top) {
			top = score;
			best = t.id;
		}
	}
	return best;
}

/**
 * A short name for a topic note: its one top heading ("# Circulatory System"). Else the file name without
 * a date in front, a kind word and a version: "2026-12-08_school_Heart_v1" is "Heart".
 */
export function topicName(basename: string, heads: { heading: string; level: number }[]): string {
	const top = heads.filter((h) => h.level === 1 && h.heading.trim());
	if (top.length === 1) return top[0].heading.trim();
	return cleanName(basename);
}

/** "2026-12-08_school_Heart_v1" is "Heart", "why-parents-let-kids-game" is "why parents let kids game". */
export function cleanName(basename: string): string {
	const s = basename
		.replace(/^\d{4}-\d{2}-\d{2}[ _-]*/, "")
		.replace(/[ _-]*v\d+$/i, "")
		.trim();
	const parts = s.split("_").filter(Boolean);
	// A small lower-case word first is a kind, like "school" or "thought".
	if (parts.length > 1 && /^[a-z]+$/.test(parts[0])) parts.shift();
	const out = parts.join(" ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
	return out || basename;
}

type Span = { a: number; b: number };

/** Ends of sentences: . ! ? and closing quotes, then a space and a capital, a number or a quote. */
const SENTENCE_END = /[.!?…]+["”’)\]]*\s+(?=["“‘'([]?[\p{Lu}\p{N}])/gu;
/** Ends of clauses inside a long sentence: ; : and dashes. */
const CLAUSE_END = /(?:[;:]|\s[—–]|—)\s*/g;

/** "Mr. Gray", "St. John", "J. Smith": that dot does not end the sentence. */
function isAbbr(t: string, dot: number): boolean {
	const before = t.slice(Math.max(0, dot - 5), dot);
	return /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|etc|e\.g|i\.e)$/i.test(before) || /(?:^|\s)\p{Lu}$/u.test(before);
}

/** The text from `from` to `to` in parts, each ending where `re` matches. */
function spansOf(t: string, from: number, to: number, re: RegExp): Span[] {
	const out: Span[] = [];
	let a = from;
	re.lastIndex = from;
	for (let m = re.exec(t); m; m = re.exec(t)) {
		const b = m.index + m[0].length;
		if (b >= to) break;
		if (b <= a || (re === SENTENCE_END && t[m.index] === "." && isAbbr(t, m.index))) continue;
		out.push({ a, b });
		a = b;
	}
	out.push({ a, b: to });
	return out;
}

/** Parts around part k, as many as fit in max, never going past lo..hi. */
function around(parts: Span[], k: number, max: number, min: number, top: number): { lo: number; hi: number } {
	let lo = k;
	let hi = k;
	for (let grew = true; grew; ) {
		grew = false;
		if (lo > min && parts[hi].b - parts[lo - 1].a <= max) {
			lo--;
			grew = true;
		}
		if (hi < top && parts[hi + 1].b - parts[lo].a <= max) {
			hi++;
			grew = true;
		}
	}
	return { lo, hi };
}

/** Where `word` is in the text, in any form ("supped" for "sup"). -1 when it is not there. */
function wordIndex(t: string, word: string, forms: (token: string) => boolean): number {
	const w = word.trim().toLowerCase();
	if (!w) return -1;
	const lt = t.toLowerCase();
	for (let i = lt.indexOf(w); i >= 0; i = lt.indexOf(w, i + 1)) {
		const edge = (c: string | undefined) => !c || !/[\p{L}\p{N}]/u.test(c);
		if (edge(lt[i - 1]) && edge(lt[i + w.length])) return i;
	}
	if (/\s/.test(w)) return lt.indexOf(w);
	for (const m of t.matchAll(/\p{L}[\p{L}'’-]*/gu)) if (forms(m[0])) return m.index;
	return -1;
}

/**
 * A quote cut down to whole words around `word`: the sentence it is in, and whole sentences around it while
 * they fit in `max`. A sentence too long on its own is cut at ; : or a dash, then at words. A text that was
 * cut mid-word (the apps keep 400 letters) loses the broken word. "…" marks every cut. `forms` says if a
 * word in the text is `word` in another form.
 */
export function trimQuote(text: string, word: string, max = 300, forms: (token: string) => boolean = () => false): string {
	let t = text.replace(/\s+/g, " ").trim();
	if (!t) return "";
	let head = false;
	let tail = false;
	const at0 = wordIndex(t, word, forms);
	// The apps keep 400 letters: only a text that long can have a broken word at its ends.
	// A space at an end says the word there is whole.
	const broken = t.length >= 380;
	const brokenStart = broken && !/^\s/.test(text);
	const brokenEnd = broken && !/\s$/.test(text);
	// Starts inside a sentence: the first word may be broken, so it goes (never the word itself).
	if (/^\p{Ll}/u.test(t)) {
		const sp = t.indexOf(" ");
		if (brokenStart && sp > 0 && (at0 < 0 || at0 > sp)) t = t.slice(sp + 1);
		head = true;
	} else if (/^[,;:.)\]—–-]/.test(t)) {
		t = t.replace(/^[,;:.)\]—–\s-]+/, "");
		head = true;
	}
	// Ends inside a sentence: the last word may be broken.
	if (!/[.!?…]["”’)\]]*$/.test(t)) {
		const sp = t.lastIndexOf(" ");
		const at = wordIndex(t, word, forms);
		if (brokenEnd && /[\p{L}\p{N}]$/u.test(t) && sp > 0 && (at < 0 || at + word.trim().length <= sp)) t = t.slice(0, sp);
		t = t.replace(/[\s,;:—–-]+$/, "");
		tail = true;
	}
	const at = Math.max(0, wordIndex(t, word, forms));
	const sents = spansOf(t, 0, t.length, SENTENCE_END);
	const n = sents.length;
	const k = Math.max(0, sents.findIndex((s) => at >= s.a && at < s.b));
	// A broken first or last sentence only shows when the word is in it.
	const s = around(sents, k, max, head && k > 0 ? 1 : 0, tail && k < n - 1 ? n - 2 : n - 1);
	let a = sents[s.lo].a;
	let b = sents[s.hi].b;
	let front = s.lo === 0 && head;
	let back = s.hi === n - 1 && tail;
	// A whole sentence shows whole, unless it is very long.
	const whole = !front && !back;
	if (b - a > (whole ? max * 1.6 : max)) {
		// One long sentence: its clauses around the word.
		const cl = spansOf(t, a, b, CLAUSE_END);
		const c = Math.max(0, cl.findIndex((x) => at >= x.a && at < x.b));
		const r = around(cl, c, max, 0, cl.length - 1);
		front = r.lo > 0 || front;
		back = r.hi < cl.length - 1 || back;
		a = cl[r.lo].a;
		b = cl[r.hi].b;
		if (b - a > max) {
			// Still too long: whole words around it.
			const words = [...t.slice(a, b).matchAll(/\S+/g)].map((m) => ({ a: a + m.index, b: a + m.index + m[0].length }));
			const w = Math.max(0, words.findIndex((x) => at < x.b));
			const r2 = around(words, w, max, 0, words.length - 1);
			front = r2.lo > 0 || front;
			back = r2.hi < words.length - 1 || back;
			a = words[r2.lo].a;
			b = words[r2.hi].b;
		}
	}
	let out = t.slice(a, b).trim();
	if (front) out = out.replace(/^[,;:—–\s-]+/, "");
	if (back) out = out.replace(/[,;:—–\s-]+$/, "");
	return (front ? "…" : "") + out + (back ? "…" : "");
}

/**
 * A meaning that an app saved cut off in the middle ("…and the left atr"): back to its last whole
 * sentence, or else its last whole word with "…". A meaning that ends well stays as it is.
 */
export function wholeMeaning(text: string): string {
	const t = text.trim();
	if (!t || /[.!?)"'”’]$/.test(t) || t.length < 120) return t;
	const end = Math.max(t.lastIndexOf(". "), t.lastIndexOf("! "), t.lastIndexOf("? "));
	if (end > 40) return t.slice(0, end + 1);
	const sp = t.lastIndexOf(" ");
	return sp > 40 ? `${t.slice(0, sp).replace(/[,;:]$/, "")}…` : t;
}

/** A note's name made short for a row: "Circulatory System" is "CS". One short word stays as it is. */
export function shortName(name: string): string {
	const words = name.split(/[\s_-]+/).filter((w) => /\p{L}|\d/u.test(w));
	if (words.length === 1 && words[0].length <= 8) return words[0];
	return words.map((w) => (/^\d+$/.test(w) ? w : [...w][0].toUpperCase())).join("") || name;
}
