// Insert topic heading: pick a topic, get a heading that links to it.
import { FuzzySuggestModal, type App } from "obsidian";
import type { Topic } from "./view";

/** "## [[2026-12-08_school_Heart_v1#Chambers|Chambers]]": a link to the part, with its name to show. */
export function topicHeading(t: Topic): string {
	if (t.obsi) return `## ${t.obsi.word}`;
	if (!t.file) return `## ${t.title}`;
	const name = (t.part ?? t.title).replace(/[[\]|#]/g, " ").trim();
	const target = `${t.file.basename}${t.part ? `#${t.part}` : ""}`;
	return `## [[${target}${name && name !== target ? `|${name}` : ""}]]`;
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

export class TopicPicker extends FuzzySuggestModal<Topic> {
	constructor(
		app: App,
		private topics: Topic[],
		private onPick: (t: Topic) => void,
	) {
		super(app);
		this.setPlaceholder(TYPE_HINT);
		vimKeys(this.inputEl, (on) => this.setPlaceholder(on ? MOVE_HINT : TYPE_HINT));
	}
	getItems(): Topic[] {
		return this.topics;
	}
	getItemText(t: Topic): string {
		return t.part ? `${t.title.split(": ")[0]}: ${t.part}` : t.title;
	}
	onChooseItem(t: Topic) {
		this.onPick(t);
	}
}
