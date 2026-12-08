// Check my words: the paragraph you are writing in. AI's answers show under each word in the side bar.
import type { Editor } from "obsidian";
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
