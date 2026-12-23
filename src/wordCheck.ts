// Check my words: the paragraph you are writing in. AI's answers show under each word in the side bar.
import type { Editor } from "obsidian";
import { wordsIn } from "./cards";
import { hashId } from "./text";

/** A paragraph's key for its saved check: the same after the colors go in, or a space changes. */
export function checkKey(text: string): string {
	const plain = text
		.replace(/<\/?mark[^>]*>/g, "")
		.replace(/==(\u{1F7E2}|\u{1F7E1}|\u{1F534})?/gu, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
	return plain ? hashId(plain) : "";
}

/** The paragraph at the cursor: the lines around it, up to a blank line or a heading. Or what you picked. */
export function paragraphAt(editor: Editor): string {
	const picked = editor.getSelection().trim();
	if (picked) return picked;
	const at = editor.getCursor().line;
	const stop = (n: number) => !editor.getLine(n).trim() || /^#{1,6}\s/.test(editor.getLine(n));
	if (stop(at)) return "";
	let a = at;
	let b = at;
	while (a > 0 && !stop(a - 1)) a--;
	while (b < editor.lastLine() && !stop(b + 1)) b++;
	const lines: string[] = [];
	for (let n = a; n <= b; n++) lines.push(editor.getLine(n));
	return lines.join("\n").trim();
}

/**
 * The heading above the cursor, and everything you wrote under it, up to the next heading. With no heading
 * above, heading is "" and line is -1.
 */
export function sectionAt(editor: Editor, from = editor.getCursor().line): { heading: string; line: number; text: string } {
	const isHead = (n: number) => /^#{1,6}\s/.test(editor.getLine(n));
	let line = -1;
	for (let n = from; n >= 0; n--) {
		if (isHead(n)) {
			line = n;
			break;
		}
	}
	if (line < 0) return { heading: "", line: -1, text: "" };
	const heading = editor.getLine(line).replace(/^#{1,6}\s+/, "").trim();
	const lines: string[] = [];
	for (let n = line + 1; n <= editor.lastLine() && !isHead(n); n++) lines.push(editor.getLine(n));
	return { heading, line, text: lines.join("\n").trim() };
}

/**
 * The paragraph you just finished: the cursor is on a blank line right under it. "" when you are still in
 * one, or the line above is a heading.
 */
export function paragraphDone(editor: Editor): string {
	const at = editor.getCursor().line;
	if (at < 1 || editor.getLine(at).trim() || editor.somethingSelected()) return "";
	const stop = (n: number) => !editor.getLine(n).trim() || /^#{1,6}\s/.test(editor.getLine(n));
	// One blank line or two: Enter, Enter is a paragraph done too.
	const end = !editor.getLine(at - 1).trim() && at >= 2 ? at - 2 : at - 1;
	if (stop(end)) return "";
	let a = end;
	while (a > 0 && !stop(a - 1)) a--;
	const lines: string[] = [];
	for (let n = a; n <= end; n++) lines.push(editor.getLine(n));
	return lines.join("\n").trim();
}

/** Obsidian's own colored highlights: an emoji right after "==" sets the color. "==🟢word==" is green. */
export const MARK_COLOR = { right: "🟢", almost: "🟡", wrong: "🔴" } as const;

/**
 * The paragraph with each checked word highlighted green (right), yellow (almost) or red (wrong), in Obsidian's
 * own syntax. A word highlighted by an earlier check gets the new color; the <mark> tags of 0.10.2 become the
 * new syntax. Only the first place each word is; a word not found is left.
 */
/**
 * The paragraph with each quote highlighted: yellow (almost) or red (wrong). A quote can run over words an
 * earlier check colored: those lose their own color and go inside the quote's, so no highlight is cut in two.
 * Case and spaces do not have to match. A quote that is not in the text is left out.
 */
/**
 * The colors Check my words put in, as edits that take them off: ==🟢word== and the <mark> tags of 0.10.2
 * become the plain word. Your own ==highlights== with no color stay. Offsets are in `text`.
 */
export function colorRemovals(text: string): { from: number; to: number; text: string }[] {
	const out: { from: number; to: number; text: string }[] = [];
	for (const m of text.matchAll(/==(?:🟢|🟡|🔴)([^=\n]+?)==|<mark style="background: #[0-9A-Fa-f]{6,8};">([^<\n]*)<\/mark>/gu))
		out.push({ from: m.index, to: m.index + m[0].length, text: m[1] ?? m[2] ?? "" });
	return out;
}

export function markQuotes(text: string, marks: { quote: string; color: keyof typeof MARK_COLOR }[]): string {
	let out = text;
	for (const m of marks) {
		const words = m.quote.trim().split(/\s+/).filter(Boolean);
		if (words.join(" ").length < 3) continue;
		// Each highlight in the text, and which characters are only its == and color.
		const regions: { start: number; end: number }[] = [];
		const syntax = new Set<number>();
		for (const r of out.matchAll(/(==(?:🟢|🟡|🔴)?)[^=\n]+?==/gu)) {
			const start = r.index;
			const end = start + r[0].length;
			regions.push({ start, end });
			for (let i = start; i < start + r[1].length; i++) syntax.add(i);
			syntax.add(end - 2).add(end - 1);
		}
		// The text without highlights, and where each of its characters is in the real text.
		let plain = "";
		const at: number[] = [];
		for (let i = 0; i < out.length; i++) {
			if (syntax.has(i)) continue;
			plain += out[i];
			at.push(i);
		}
		const esc = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
		const found = new RegExp(esc, "iu").exec(plain);
		if (!found) continue;
		let start = at[found.index];
		let end = at[found.index + found[0].length - 1] + 1;
		for (const r of regions) {
			if (r.start < end && r.end > start) {
				start = Math.min(start, r.start);
				end = Math.max(end, r.end);
			}
		}
		const inside = out.slice(start, end).replace(/==(?:🟢|🟡|🔴)?([^=\n]+?)==/gu, "$1");
		out = out.slice(0, start) + `==${MARK_COLOR[m.color]}${inside}==` + out.slice(end);
	}
	return out;
}

export function colorWords(text: string, marks: { found: string; color: keyof typeof MARK_COLOR }[]): string {
	let out = text;
	for (const m of marks) {
		const w = m.found.trim();
		if (!w) continue;
		const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const tag = (s: string) => `==${MARK_COLOR[m.color]}${s}==`;
		const old = new RegExp(`==(?:🟢|🟡|🔴)(${esc})==|<mark style="background: #[0-9A-Fa-f]{6,8};">(${esc})</mark>`, "iu");
		if (old.test(out)) {
			out = out.replace(old, (_, a?: string, b?: string) => tag(a ?? b ?? w));
			continue;
		}
		// Not inside a link, a tag or another highlight: only plain text.
		const re = new RegExp(`(?<![\\p{L}\\[|#=>-])(${esc})(?![\\p{L}\\]|<=])`, "iu");
		out = out.replace(re, (s) => tag(s));
	}
	return out;
}

/** The text cut into paragraphs, with what is between them kept, so it can be put back the same. */
export function splitParas(text: string): string[] {
	return text.split(/(\n\s*\n)/);
}

/**
 * A paragraph that is only a quote: "> text", or a quote callout, as the Clips plugin and the film card put in.
 * Its words are not yours, so they are not checked. What you write in any other callout is yours.
 */
export function isQuote(para: string): boolean {
	const lines = para.trim().split("\n");
	if (!lines.every((l) => /^\s*>/.test(l))) return false;
	const callout = /^\s*>\s*\[!([^\]|]+)/.exec(lines[0]);
	return !callout || /^(quote|cite)$/i.test(callout[1].trim());
}

/** The text without the quotes in it. */
export function ownWords(text: string): string {
	return splitParas(text)
		.filter((p) => !isQuote(p))
		.join("");
}

/**
 * Each use of each saved word, paragraph by paragraph. n: which use of that word it is (0: the first).
 * A word used in two paragraphs is checked in both. sentence: where it is, when the word is used again.
 */
export function usesIn(text: string, words: string[], max = 60): { word: string; found: string; para: number; n: number; sentence: string }[] {
	const parts = splitParas(text);
	const out: { word: string; found: string; para: number; n: number; sentence: string }[] = [];
	const count = new Map<string, number>();
	parts.forEach((p, i) => {
		if (i % 2 || !p.trim() || isQuote(p)) return;
		for (const h of wordsIn(p, words, max)) {
			const n = count.get(h.word) ?? 0;
			count.set(h.word, n + 1);
			const sentence = (p.match(/[^.!?\n]+[.!?]*/g) ?? [p]).find((s) => s.toLowerCase().includes(h.found.toLowerCase()))?.trim() ?? "";
			out.push({ ...h, para: i, n, sentence });
		}
	});
	// The sentence only helps when the word is there more than once.
	for (const u of out) if ((count.get(u.word) ?? 0) < 2) u.sentence = "";
	return out.slice(0, max);
}

/** Colors each use in its own paragraph, so a second use gets its own color. */
export function colorByParagraph(text: string, marks: { found: string; color: keyof typeof MARK_COLOR; para: number }[]): string {
	const parts = splitParas(text);
	return parts.map((p, i) => (i % 2 ? p : colorWords(p, marks.filter((m) => m.para === i)))).join("");
}

/** One result for each word, the worst of its uses: a wrong use is never hidden by a right one. */
export function worstPerWord<T extends { word: string; found: string; right: boolean; almost: boolean }>(checks: T[]): T[] {
	const rank = (c: T) => (!c.found ? -1 : c.right ? 0 : c.almost ? 1 : 2);
	const out = new Map<string, T>();
	for (const c of checks) {
		const had = out.get(c.word);
		if (!had || rank(c) > rank(had)) out.set(c.word, c);
	}
	return [...out.values()];
}
