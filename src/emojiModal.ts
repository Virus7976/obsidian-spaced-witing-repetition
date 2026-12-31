// The emoji picker: a grid of emoji that fit a name. Used in "New topic note" and in "Pick an emoji for
// this note". Nothing changes in a note until you click an emoji.
import { ButtonComponent, Modal, SearchComponent, type TFile } from "obsidian";
import { BUILT_IN, relatedWords, suggestEmojis, type Emoji } from "./emoji";
import type SpacedWritingPlugin from "./main";
import { focusBack } from "./focusBack";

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
		roving();
	};
	// One Tab stop for the whole grid, as in a list: the picked emoji, else the first. Arrows move inside it.
	const roving = (on?: HTMLElement) => {
		const all = Array.from(grid.querySelectorAll<HTMLElement>(".sw-emoji"));
		const stop = on ?? all.find((c) => c.hasClass("is-picked")) ?? all[0];
		for (const c of all) c.tabIndex = c === stop ? 0 : -1;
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
	// Keys. For Sidebar Jump the grid is one stop for j and k, and keys inside it are ours.
	// (Older Sidebar Jump knows only "ignore": then it skips the grid and leaves its keys to us.)
	grid.dataset.sidebarJumpBox = "";
	grid.dataset.sidebarJumpIgnore = "";
	const cells = () => Array.from(grid.querySelectorAll<HTMLElement>(".sw-emoji"));
	const go = (cell: HTMLElement | undefined) => {
		if (!cell) return;
		roving(cell);
		cell.focus();
		cell.scrollIntoView({ block: "nearest" });
	};
	// The search box above the grid: Down arrow or Enter goes into the grid, to the picked emoji or the first.
	const box = el.querySelector<HTMLInputElement>(".sw-emoji-search");
	box?.addEventListener("keydown", (e) => {
		if (e.isComposing || (e.key !== "ArrowDown" && e.key !== "Enter")) return;
		const all = cells();
		if (!all.length) return;
		e.preventDefault();
		go(all.find((c) => c.hasClass("is-picked")) ?? all[0]);
	});
	// In the grid: arrows or h, j, k, l move. k on the top row goes up to the search box, j on the bottom row to the button.
	grid.addEventListener("keydown", (e) => {
		if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
		const by = ({ ArrowLeft: "left", h: "left", ArrowRight: "right", l: "right", ArrowUp: "up", k: "up", ArrowDown: "down", j: "down" } as Record<string, string>)[e.key];
		const all = cells();
		const at = all.indexOf(e.target as HTMLElement);
		if (!by || at < 0) return;
		e.preventDefault();
		e.stopPropagation();
		const cols = Math.max(1, all.filter((c) => c.offsetTop === all[0].offsetTop).length);
		if (by === "left") go(all[Math.max(0, at - 1)]);
		else if (by === "right") go(all[Math.min(all.length - 1, at + 1)]);
		else if (by === "up") {
			if (at >= cols) go(all[at - cols]);
			else box?.focus();
		} else if (at + cols < all.length) go(all[at + cols]);
		// Last row, but a cell sits below in the next row only partly filled: go to the last cell.
		else if (Math.floor(at / cols) < Math.floor((all.length - 1) / cols)) go(all[all.length - 1]);
		else el.querySelector<HTMLElement>(".modal-button-container .mod-cta")?.focus();
	});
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
		contentEl.createEl("p", { cls: "setting-item-description", text: `For "${this.file.basename}". It shows in the list in place of the initials. Click it again to take it off.` });
		const search = new SearchComponent(contentEl).setPlaceholder("Look for an emoji, like heart").setValue(this.name);
		search.inputEl.addClass("sw-emoji-search");
		search.inputEl.setAttr("aria-label", "Look for an emoji");
		const picker = drawEmojiPicker(contentEl, this.plugin, now, (e) => {
			void this.plugin.setEmoji(this.file, e);
		});
		picker.search(this.name);
		search.onChange((v) => picker.search(v));
		const row = contentEl.createDiv({ cls: "modal-button-container" });
		new ButtonComponent(row).setButtonText("Done").setCta().onClick(() => this.close());
		window.setTimeout(() => search.inputEl.select(), 0);
	}

	onClose() {
		this.contentEl.empty();
		focusBack(this.app);
	}
}
