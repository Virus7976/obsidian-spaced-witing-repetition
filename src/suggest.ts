// Suggest my words: while you write, a small box under the word you just typed shows your saved words that
// could go there ("teaching" shows "didactic"). Tab puts the first one in, a click puts that one in. Enter,
// Escape and every other key work as before: the box only goes away.
import { Prec, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, showTooltip, type Tooltip } from "@codemirror/view";
import type SpacedWritingPlugin from "./main";
import { likeCase, suggestFor } from "./words";

interface Hint {
	from: number;
	to: number;
	typed: string;
	words: string[];
}

const clear = StateEffect.define<null>();

/** The word right before the cursor, when the cursor is at its end. */
function wordBefore(state: EditorState): { from: number; to: number; text: string } | null {
	const sel = state.selection.main;
	if (!sel.empty) return null;
	const line = state.doc.lineAt(sel.head);
	const before = line.text.slice(0, sel.head - line.from);
	const after = line.text.slice(sel.head - line.from, sel.head - line.from + 1);
	if (/[\p{L}'’-]/u.test(after)) return null;
	const m = /[\p{L}][\p{L}'’-]*$/u.exec(before);
	if (!m) return null;
	return { from: sel.head - m[0].length, to: sel.head, text: m[0] };
}

export function suggestExtension(plugin: SpacedWritingPlugin): Extension {
	const hint = StateField.define<Hint | null>({
		create: () => null,
		update(value, tr) {
			if (tr.effects.some((e) => e.is(clear))) return null;
			if (!plugin.settings.suggestWords) return null;
			if (tr.docChanged && tr.isUserEvent("input.type")) {
				const w = wordBefore(tr.state);
				if (!w) return null;
				const words = suggestFor(w.text, plugin.wordIndex);
				return words.length ? { from: w.from, to: w.to, typed: w.text, words } : null;
			}
			// Anything else, like moving the cursor or Enter: the box goes away.
			if (value && (tr.docChanged || tr.selection)) return null;
			return value;
		},
		provide: (f) =>
			showTooltip.from(f, (h): Tooltip | null =>
				h
					? {
							pos: h.from,
							above: false,
							strictSide: false,
							create: (view) => ({ dom: drawBox(plugin, view, h) }),
						}
					: null,
			),
	});

	const put = (view: EditorView, h: Hint, word: string) => {
		const text = likeCase(h.typed, word);
		view.dispatch({ changes: { from: h.from, to: h.to, insert: text }, selection: { anchor: h.from + text.length }, effects: clear.of(null), userEvent: "input.complete" });
	};

	const keys = Prec.highest(
		keymap.of([
			{
				key: "Tab",
				run: (view) => {
					const h = view.state.field(hint, false);
					if (!h) return false;
					put(view, h, h.words[0]);
					return true;
				},
			},
			{
				key: "Escape",
				run: (view) => {
					if (view.state.field(hint, false)) view.dispatch({ effects: clear.of(null) });
					// Escape still does what it did, Vim too.
					return false;
				},
			},
		]),
	);

	return [hint, keys];

	function drawBox(p: SpacedWritingPlugin, view: EditorView, h: Hint): HTMLElement {
		const box = createDiv({ cls: "sw-suggest" });
		h.words.forEach((w, i) => {
			const row = box.createDiv({ cls: "sw-suggest-row", attr: { role: "button", "aria-label": `Use "${w}"` } });
			row.createSpan({ cls: "sw-suggest-word", text: w });
			const m = p.meaningOf(w);
			if (m) row.createSpan({ cls: "sw-suggest-meaning", text: m });
			if (i === 0) row.createSpan({ cls: "sw-suggest-key", text: "Tab" });
			// Mouse down, not click: the editor keeps its focus and cursor.
			row.addEventListener("mousedown", (e) => {
				e.preventDefault();
				put(view, h, w);
			});
		});
		return box;
	}
}
