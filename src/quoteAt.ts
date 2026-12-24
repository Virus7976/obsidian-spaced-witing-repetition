// The quote at the cursor, in the shape the Obsi apps, Clips and Reel write it, so it can be reviewed here.
// No Obsidian parts, so it can be tested on its own.
//
// The shared shape: the quote as > lines (often "> ==🟡words==", with a "> [1:23](link)" time line or a
// " [↗](link)" at its end), then your own note and #tags, then a "> [!context]" callout, then a ^hl- block id.
// Also read: a plain > quote or a > [!quote] callout, the older "> 🟡 words" with "> — 1:23:45" under it, and the
// citation this plugin puts in ("> words", ">", "> [[Note#^hl-x|Source]]").
import { appendQuote } from "./cards";
import { parseCards } from "./obsi";

export interface FoundQuote {
	/** The quote, one line for each line it has. */
	text: string;
	/** Who said it or where it is from, when the quote says. "" when it does not. */
	source: string;
}

/** The colour dot an app puts before a highlight: 🟡 🔴 🟢 🔵 🟣 🟠 and the like. */
const DOT = /^(?:[\u{1F7E0}-\u{1F7EB}\u{1F534}\u{1F535}\u26AA\u26AB]\uFE0F?)\s*/u;
const HEADING = /^#{1,6}\s/;
const BLOCK_ID = /\s*\^[\w-]+\s*$/;
/** A callout that is AI's context about the quote, not the quote: > [!context], or > [!info] Context. */
const CONTEXT = /^\[!(?:context|info\]\s*Context)\b/i;
/** A line that is only a time or a link back: "[1:23:45](link)", "— 1:23:45", "[↗](link)". */
const ONLY_LINK = /^(?:\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]\([^)]*\)|[—–-]\s*(?:\d{1,2}:)?\d{1,2}:\d{2}|\[↗\]\([^)]*\))$/;
/** A line that names the source: "— Name", "– Name", "-- Name", "~ Name". */
const SOURCE = /^(?:—|– |-- |~ )/;

const isQuoteLine = (l: string) => /^\s*>/.test(l);
const inner = (l: string) => l.trim().replace(/^>\s?/, "");

/** Links as their names: "[[Note#^x|Name]]" is "Name", "[[Note]]" is "Note", "[text](url)" is "text". */
function linkNames(s: string): string {
	return s
		.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.trim();
}

/** One line of a quote as words: no marks, no colour dot, no link back, no block id. */
function cleanLine(l: string): string {
	return l
		.replace(BLOCK_ID, "")
		.replace(/\s*\[↗\]\([^)]*\)\s*$/, "")
		.split("==")
		.join("")
		.replace(/<\/?mark[^>]*>/g, "")
		.trim()
		.replace(DOT, "")
		.trim();
}

/** The run of > lines around line `at`: its first and last line. Null when `at` is not a > line. */
function blockAround(lines: string[], at: number): { from: number; to: number } | null {
	if (!isQuoteLine(lines[at] ?? "")) return null;
	let from = at;
	let to = at;
	while (from > 0 && isQuoteLine(lines[from - 1])) from--;
	while (to < lines.length - 1 && isQuoteLine(lines[to + 1])) to++;
	return { from, to };
}

const isContext = (lines: string[], b: { from: number; to: number }) => CONTEXT.test(inner(lines[b.from]));

/**
 * The quote block for the cursor on line `at`: the > block it is in, or, from your note, the context callout or the
 * block id under a quote, the quote above. It never goes past a heading, a block id that ends the clip above, or
 * more than one paragraph of your own words.
 */
function quoteBlock(lines: string[], at: number): { from: number; to: number } | null {
	const here = blockAround(lines, at);
	if (here && !isContext(lines, here)) return here;
	if (HEADING.test((lines[at] ?? "").trim())) return null;
	// The cursor on a line of your own words: that is the one paragraph allowed.
	const own = !here && !!lines[at]?.trim() && !/^\^[\w-]+$/.test(lines[at].trim());
	let paragraphs = own ? 1 : 0;
	let inText = own;
	for (let n = (here ? here.from : at) - 1; n >= 0 && n >= at - 40; n--) {
		const l = lines[n];
		const t = l.trim();
		if (HEADING.test(t)) return null;
		if (isQuoteLine(l)) {
			const b = blockAround(lines, n);
			if (!b) return null;
			if (!isContext(lines, b)) return b;
			n = b.from;
			inText = false;
			continue;
		}
		// The block id of the clip above: the cursor is past that clip.
		if (/^\^[\w-]+$/.test(t)) return null;
		if (!t) {
			inText = false;
			continue;
		}
		if (!inText) {
			inText = true;
			if (++paragraphs > 1) return null;
		}
	}
	return null;
}

/**
 * The quote at line `at` (counted from 0) of `lines`, with its source when the quote names one. Null when the
 * cursor is not on a quote or on the note, context or block id that belongs to one.
 */
export function quoteAt(lines: string[], at: number): FoundQuote | null {
	const b = quoteBlock(lines, at);
	if (!b) return null;
	// Each line's words; "" between paragraphs. Nested > > lines (a note inside the quote) are left out.
	const raw: string[] = [];
	for (let n = b.from; n <= b.to; n++) {
		const l = inner(lines[n]);
		if (l.startsWith(">")) continue;
		// A callout's first line is its kind and title, not the quote.
		if (n === b.from && /^\[![^\]]*\]/.test(l)) continue;
		raw.push(l.trim());
	}
	let source = "";
	// A source line under the block, the way Cards.md writes it: "— Name".
	const below = (lines[b.to + 1] ?? "").trim();
	if (SOURCE.test(below) && !ONLY_LINK.test(below)) source = linkNames(below.replace(/^[—–\-~ ]+/, ""));
	const parts: string[][] = [[]];
	for (const l of raw) {
		if (!l) parts.push([]);
		else parts[parts.length - 1].push(l);
	}
	const kept = parts.filter((p) => p.length);
	// The citation this plugin puts in: the quote, an empty > line, then the source on its own line.
	if (!source && kept.length > 1 && kept[kept.length - 1].length === 1 && !ONLY_LINK.test(kept[kept.length - 1][0])) source = linkNames((kept.pop() ?? [""])[0].replace(/^[—–\-~ ]+/, ""));
	const words: string[] = [];
	for (const l of kept.flat()) {
		if (ONLY_LINK.test(l.replace(BLOCK_ID, "").trim())) continue;
		if (SOURCE.test(l)) {
			if (!source) source = linkNames(l.replace(/^[—–\-~ ]+/, ""));
			continue;
		}
		const w = cleanLine(l);
		if (w) words.push(w);
	}
	const text = words.join("\n");
	if (text.replace(/\s+/g, " ").trim().length < 3) return null;
	return { text, source: source.replace(BLOCK_ID, "").trim() };
}

/** The id and words the quote has once it is in Cards.md, read back the way the list reads it. Null when too short. */
export function quoteCard(q: FoundQuote): { id: string; word: string } | null {
	const o = parseCards(appendQuote("", q.text, q.source))[0];
	return o && o.kind === "quote" ? { id: o.id, word: o.word } : null;
}
