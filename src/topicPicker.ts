// Insert topic heading: pick a topic, get a heading that links to it.
import { FuzzySuggestModal, Keymap, Platform, type App, type Editor, type FuzzyMatch } from "obsidian";
import type { Topic } from "./view";
import { headingAt, headingPlacement, topicLink } from "./cite";
import { safeSpot } from "./safeSpot";
import { pickerKeys } from "./pickerKeys";
import { focusBack } from "./focusBack";

/**
 * A link to a topic from the note at `from`: "[[2026-12-08_school_Heart_v1#Chambers|Chambers]]". With `app`, made
 * the vault's way (a path when two notes share the name, Markdown links when set), else a wikilink by name.
 */
export function topicLinkFor(t: Topic, app?: App, from = ""): string {
	const f = t.file;
	if (!f) return t.title;
	return topicLink(f.basename, t.part, t.title, app ? (sub, shown) => app.fileManager.generateMarkdownLink(f, from, sub, shown) : undefined);
}

/** "## [[2026-12-08_school_Heart_v1#Chambers|Chambers]]": a link to the part, with its name to show. */
export function topicHeading(t: Topic, level = 2, app?: App, from = ""): string {
	if (t.obsi) return headingAt(level, t.obsi.word);
	if (!t.file) return headingAt(level, t.title);
	return headingAt(level, topicLinkFor(t, app, from));
}

/**
 * Where text may go at the cursor: after a selection, never over it, and never in the frontmatter (a note just
 * opened has the cursor on its first line) or a code block. `moved` says it was moved out of one of those.
 */
export function safeCursor(editor: Editor): { line: number; ch: number; moved: boolean } {
	const to = editor.getCursor("to");
	const lines: string[] = [];
	for (let i = 0; i < editor.lineCount(); i++) lines.push(editor.getLine(i));
	const spot = safeSpot(lines, to.line);
	return spot ? { ...spot, moved: true } : { line: to.line, ch: to.ch, moved: false };
}

/** Puts a heading on lines of its own at the cursor's line, and the cursor under it, ready to write. */
export function putHeading(editor: Editor, head: string): void {
	const cur = safeCursor(editor);
	const line = editor.getLine(cur.line);
	const put = headingPlacement(line, cur.line > 0 ? editor.getLine(cur.line - 1) : "", head);
	const from = { line: cur.line, ch: put.from };
	const text = put.text;
	editor.replaceRange(text, from, { line: cur.line, ch: line.length });
	editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + text.length));
}

const TYPE_HINT = "Which topic are you writing about? (Tab: move with j and k)";
const MOVE_HINT = "j and k move, l or Enter picks, i to type";

/**
 * Vim keys in a search box. Ctrl+J and Ctrl+K move at any time. Tab turns on moving mode: then j and k
 * move, l picks, and i (or Tab again) goes back to typing.
 */
export function vimKeys(input: HTMLInputElement, onMode: (moving: boolean) => void) {
	let moving = false;
	const mode = (on: boolean) => {
		moving = on;
		input.toggleClass("sw-moving", on);
		onMode(on);
	};
	const send = (key: string) => input.doc.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
	input.addEventListener(
		"keydown",
		(e) => {
			const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
			let to = "";
			if (e.key === "Tab" && plain) mode(!moving);
			else if (e.ctrlKey && !e.altKey && !e.metaKey && (e.key === "j" || e.key === "k")) to = e.key === "j" ? "ArrowDown" : "ArrowUp";
			else if (moving && plain && (e.key === "j" || e.key === "k")) to = e.key === "j" ? "ArrowDown" : "ArrowUp";
			else if (moving && plain && e.key === "l") to = "Enter";
			else if (moving && plain && e.key === "i") mode(false);
			else if (moving && plain && e.key.length === 1) {
				// Any other letter: back to typing, and the letter goes in.
				mode(false);
				return;
			} else return;
			e.preventDefault();
			e.stopImmediatePropagation();
			if (to) send(to);
		},
		true,
	);
}

/** What a pick does: Enter a heading, Shift+Enter a link in your sentence, Ctrl+Enter opens the note. The same keys as Find and cite. */
export type PickMode = "heading" | "link" | "open";

export class TopicPicker extends FuzzySuggestModal<Topic> {
	constructor(
		app: App,
		private topics: Topic[],
		private onPick: (t: Topic, mode: PickMode) => void,
		/** The line under each name: where it is from and when it is due. */
		private noteFor?: (t: Topic) => string,
	) {
		super(app);
		this.setPlaceholder(TYPE_HINT);
		this.emptyStateText = topics.length ? "No topic matches. Try fewer letters." : "No topics yet. Right-click a note and pick Write about this later.";
		vimKeys(this.inputEl, (on) => this.setPlaceholder(on ? MOVE_HINT : TYPE_HINT));
		this.setInstructions(pickerKeys("insert a heading", [{ command: "shift ↵", purpose: "to link in your sentence" }], Platform.isMacOS ? "cmd" : "ctrl"));
		this.scope.register(["Shift"], "Enter", (e) => {
			this.selectActiveSuggestion(e);
			return false;
		});
		this.scope.register(["Mod"], "Enter", (e) => {
			this.selectActiveSuggestion(e);
			return false;
		});
	}
	getItems(): Topic[] {
		return this.topics;
	}
	getItemText(t: Topic): string {
		return t.part ? `${t.title.split(": ")[0]}: ${t.part}` : t.title;
	}
	renderSuggestion(m: FuzzyMatch<Topic>, el: HTMLElement) {
		const note = this.noteFor?.(m.item);
		if (!note) return super.renderSuggestion(m, el);
		el.addClass("mod-complex");
		const content = el.createDiv({ cls: "suggestion-content" });
		super.renderSuggestion(m, content.createDiv({ cls: "suggestion-title" }));
		content.createDiv({ cls: "suggestion-note", text: note });
	}
	onChooseItem(t: Topic, e: MouseEvent | KeyboardEvent) {
		this.onPick(t, Keymap.isModEvent(e) ? "open" : e.shiftKey ? "link" : "heading");
	}

	onClose() {
		super.onClose();
		focusBack(this.app);
	}
}
