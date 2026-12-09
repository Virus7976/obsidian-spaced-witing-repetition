// The emoji picker: a grid of emoji that fit a name. Used in "New topic note" and in "Pick an emoji for
// this note". Nothing changes in a note until you click an emoji.
import { Modal, type TFile } from "obsidian";
import { BUILT_IN, relatedWords, suggestEmojis, type Emoji } from "./emoji";
import type SpacedWritingPlugin from "./main";

export interface EmojiPicker {
	/** Look again for this name. Waits a short time, so typing is not slowed. */
	search(name: string): void;
	/** The emoji picked now, or "" for none. */
	picked(): string;
}

/** Draws the grid in `el`. `onPick` gets the emoji, or "" when you click it again to take it off. */
export function drawEmojiPicker(el: HTMLElement, plugin: SpacedWritingPlugin, start: string, onPick: (e: string) => void): EmojiPicker {
	const grid = el.createDiv({ cls: "sw-emoji-grid", attr: { role: "listbox", "aria-label": "Emoji" } });
	const status = el.createDiv({ cls: "sw-muted sw-emoji-status" });
	let chosen = start;
	let timer = 0;
	let run = 0;
	const draw = (found: Emoji[]) => {
		grid.empty();
		// Few found: school emoji fill the grid, so there is always something to pick.
		const list = found.length >= 16 ? found : [...found, ...BUILT_IN.filter((b) => !found.some((x) => x.e === b.e))].slice(0, 30);
		const shown = chosen && !list.some((x) => x.e === chosen) ? [{ e: chosen, label: "picked", tags: [] }, ...list] : list;
		for (const x of shown) {
			const b = grid.createEl("button", { cls: "sw-emoji", text: x.e, attr: { type: "button", role: "option", "aria-label": x.label, title: x.label, "aria-selected": String(x.e === chosen) } });
			b.toggleClass("is-picked", x.e === chosen);
			b.addEventListener("click", () => {
				chosen = chosen === x.e ? "" : x.e;
				for (const o of Array.from(grid.children)) {
					const yes = o.textContent === chosen;
					o.toggleClass("is-picked", yes);
					o.setAttr("aria-selected", String(yes));
				}
				onPick(chosen);
			});
		}
	};
	const look = async (name: string) => {
		const me = ++run;
		status.setText("Looking for emoji…");
		const list = await plugin.emojiList();
		let found = suggestEmojis(name, [], list);
		if (me !== run) return;
		draw(found);
		// Words that mean about the same give more to pick from. AI picks, when AI is set up, come first.
		if (name.trim()) {
			const [near, fromAi] = await Promise.all([plugin.settings.emojiOnline ? relatedWords(name) : Promise.resolve([]), plugin.ai.emojis(name)]);
			if (me !== run) return;
			if (near.length) found = suggestEmojis(name, near, list);
			const bare = (e: string) => e.replace(/️/g, "");
			const label = (e: string) => list.find((x) => bare(x.e) === bare(e))?.label ?? "AI pick";
			const ai = fromAi.map((e) => ({ e, label: label(e) + " (AI)", tags: [] }));
			found = [...ai, ...found.filter((x) => !fromAi.includes(x.e))].slice(0, 30);
			draw(found);
		}
		status.setText(found.length ? "" : name.trim() ? "Nothing fits this name well. Here are some school emoji, or type a word to look for." : "");
	};
	const api: EmojiPicker = {
		search(name: string) {
			window.clearTimeout(timer);
			timer = window.setTimeout(() => void look(name), 350);
		},
		picked: () => chosen,
	};
	return api;
}

/** "Pick an emoji for this note": the `emoji` property, shown in the list in place of initials. */
export class EmojiModal extends Modal {
	constructor(
		private plugin: SpacedWritingPlugin,
		private file: TFile,
		private name: string,
	) {
		super(plugin.app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle("Pick an emoji");
		const now = this.plugin.noteEmoji(this.file);
		contentEl.createEl("p", { cls: "sw-muted", text: `For "${this.file.basename}". It shows in the list in place of the initials. Click it again to take it off.` });
		const input = contentEl.createEl("input", { cls: "sw-emoji-search", attr: { type: "search", placeholder: "Look for an emoji, like heart", "aria-label": "Look for an emoji" } });
		input.value = this.name;
		const picker = drawEmojiPicker(contentEl, this.plugin, now, (e) => {
			void this.plugin.setEmoji(this.file, e);
		});
		picker.search(this.name);
		input.addEventListener("input", () => picker.search(input.value));
		const row = contentEl.createDiv({ cls: "modal-button-container" });
		row.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } }).addEventListener("click", () => this.close());
		window.setTimeout(() => input.select(), 0);
	}

	onClose() {
		this.contentEl.empty();
	}
}
