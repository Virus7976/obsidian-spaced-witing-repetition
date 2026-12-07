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
