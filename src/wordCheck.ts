// Check my words: the paragraph you are writing in. AI's answers show under each word in the side bar.
import type { Editor } from "obsidian";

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

/** Highlightr's green, yellow and red, so the marks look like the ones you make with it. */
export const MARK_COLOR = { right: "#BBFABBA6", almost: "#FFF3A3A6", wrong: "#FF5582A6" } as const;

/**
 * The paragraph with each checked word in a green (right), yellow (almost) or red (wrong) <mark>. A word that has a mark from
 * an earlier check gets the new color. Only the first place each word is; a word not found is left.
 */
export function colorWords(text: string, marks: { found: string; color: keyof typeof MARK_COLOR }[]): string {
	let out = text;
	for (const m of marks) {
		const w = m.found.trim();
		if (!w) continue;
		const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const tag = (s: string) => `<mark style="background: ${MARK_COLOR[m.color]};">${s}</mark>`;
		const old = new RegExp(`<mark style="background: #[0-9A-Fa-f]{6,8};">(${esc})</mark>`, "i");
		if (old.test(out)) {
			out = out.replace(old, (_, s: string) => tag(s));
			continue;
		}
		// Not inside a link, a tag or another mark: only plain text.
		const re = new RegExp(`(?<![\\p{L}\\[|#=>-])(${esc})(?![\\p{L}\\]|<=])`, "iu");
		out = out.replace(re, (s) => tag(s));
	}
	return out;
}
