// The side bar. It lists today's questions. You write them in your own note, with your own headings.
// Then you check each one here: what the topic really says, AI's check if you use it, and a grade.
import { ItemView, Keymap, MarkdownRenderer, MarkdownView, Menu, Notice, Platform, Scope, setIcon, TFile, type WorkspaceLeaf } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { DAY, dayEnd, daysLabel, isNew, kindOf as cardKind, LEARNING, preview, RELEARNING, shortDays, type Grade } from "./fsrs";
import { hideAsCloze, isCloze } from "./cards";
import { answerText, itemText, itemTitle, type ObsiItem } from "./obsi";
import { WordsModal } from "./wordsModal";
import type { Prompt } from "./prompts";
import type { AiCheck, ListSort } from "./settings";
import type { WordCheck } from "./ai";
import { answerRegion, headingLine, noteBody, plural, removeEmptyBlock, sectionUnder } from "./text";
import { changeText, cueImage, insertQuestion, liveText } from "./vaultParts";
import { WordPrompt } from "./wordPrompt";

type NewKind = "card" | "cloze" | "quote";

export const VIEW_TYPE = "spaced-writing-panel";

/** The kinds, in the order the filter menu shows them. */
export const KIND_ORDER = ["Idea", "Picture", "Word", "Card", "Cloze", "Quote", "Highlight"];

/** Two answers only. Wrong is FSRS "Again", right is "Good". Key 1 is wrong, key 2 is right. */
const WRONG: Grade = 1;
const RIGHT: Grade = 3;
/** Almost right: you practised it, but it was hard. */
const HARD: Grade = 2;
const gradeName = (g: Grade) => (g >= RIGHT ? "Right" : "Wrong");

/** Something to write about: a topic note, or a word, card or quote from the Obsi apps. */
export interface Topic {
	/** The key for its schedule: the note path, or "obsi:<word>". */
	id: string;
	title: string;
	file: TFile | null;
	obsi: ObsiItem | null;
	/** One heading of the note: only the text under it is checked. */
	part?: string;
}

export interface Turn {
	topic: Topic;
	prompt: Prompt;
}

/** One question in today's list, and how far you are with it. */
interface Item extends Turn {
	/** The note it was put in, and the question's first line there. */
	file: TFile | null;
	marker: string;
	/** Being checked now: shows the topic and the grades. */
	open: boolean;
	answer: string;
	noteText: string;
	ai: AiCheck | null;
	aiBusy: boolean;
	/** The grade given, and the days until it comes back. */
	grade: Grade | null;
	days: number;
	/** Check my words: what AI said about how you used it, shown under its row. */
	usage?: WordCheck;
	/** Answered, with an AI result: open to read the result only. */
	peek?: boolean;
}

export class SessionView extends ItemView {
	private items: Item[] = [];
	/** A paragraph checked before, shown on its own page. Null: the list. */
	private saved: { items: Item[]; at: number; onLeave: () => void } | null = null;
	private headEl!: HTMLElement;
	private bodyEl!: HTMLElement;
	/** The "New card" form at the top: which kind is open (null: closed), what is typed, and the last result. */
	private newKind: NewKind | null = null;
	/** Card: also ask back to front. Kept for the next card. */
	private newRev = false;
	private newA = "";
	private newB = "";
	private newMsg = "";
	/** Where you were before a key brought you here. Esc takes you back. */
	private backTo: WorkspaceLeaf | null = null;
	/**
	 * Keys for the form. Obsidian runs its own hotkeys (Ctrl+Enter is one) before a text box sees the key,
	 * so the form's keys go in a Scope that is on top while the form has focus.
	 */
	private formScope: Scope | null = null;
	private formSubmit: (() => void) | null = null;

	private formKeys(on: boolean) {
		if (on && !this.formScope) {
			const scope = new Scope(this.app.scope);
			scope.register(["Mod"], "Enter", () => {
				this.formSubmit?.();
				return false;
			});
			scope.register([], "Escape", () => {
				this.closeNew(true);
				return false;
			});
			// As in Anki: hides what you picked as the next cloze.
			scope.register(["Mod", "Shift"], "C", () => {
				this.hidePicked();
				return false;
			});
			this.app.keymap.pushScope(scope);
			this.formScope = scope;
		} else if (!on && this.formScope) {
			this.app.keymap.popScope(this.formScope);
			this.formScope = null;
		}
	}

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: SpacedWritingPlugin,
	) {
		super(leaf);
	}

	getViewType() {
		return VIEW_TYPE;
	}

	getDisplayText() {
		return "Writing";
	}

	getIcon() {
		return "pen-line";
	}

	/** The text size from Settings, as a class on the panel. */
	applySize() {
		const root = this.contentEl;
		root.removeClass("sw-size-small", "sw-size-medium", "sw-size-large");
		root.addClass(`sw-size-${this.plugin.settings.textSize}`);
	}

	async onOpen() {
		const root = this.contentEl;
		root.empty();
		root.addClass("sw-panel");
		this.applySize();
		this.headEl = root.createDiv({ cls: "sw-panel-head" });
		this.bodyEl = root.createDiv({ cls: "sw-panel-body" });
		this.registerDomEvent(root, "keydown", (e) => this.onKey(e));
		// A card in its 1 or 10 minute learning step comes back into this list when it is due.
		this.registerInterval(window.setInterval(() => this.bringBack(), 20 * 1000));
		this.draw();
	}

	async onClose() {
		this.formKeys(false);
		this.contentEl.empty();
	}

	/** A list is up and not every question is graded. */
	get running(): boolean {
		return this.items.some((i) => !i.grade);
	}

	/** Shows today's questions. */
	start(turns: Turn[]) {
		this.items = turns.map((t) => ({ ...t, file: null, marker: "", open: false, answer: "", noteText: "", ai: null, aiBusy: false, grade: null, days: 0 }));
		this.draw();
	}

	/** Puts things you just added at the end of the list. Ones already in it are left as they are. */
	addTurns(turns: Turn[]) {
		const have = new Set(this.items.map((i) => i.topic.id));
		const fresh = turns.filter((t) => !have.has(t.topic.id));
		if (!fresh.length) return;
		this.items.push(...fresh.map((t) => ({ ...t, file: null, marker: "", open: false, answer: "", noteText: "", ai: null, aiBusy: false, grade: null, days: 0 })));
		this.draw();
	}

	/** Takes out of the list the Obsi things that are gone from the files, for example after Delete. */
	dropGone(alive: Set<string>) {
		const n = this.items.length;
		this.items = this.items.filter((i) => !i.topic.obsi || alive.has(i.topic.id));
		if (this.items.length !== n) this.draw();
	}

	/** A list is up, graded or not. */
	get hasList(): boolean {
		return this.items.length > 0;
	}

	/** Takes the list away. */
	clear() {
		this.items = [];
		this.draw();
	}

	/** Graded cards that are learning, and due again now, can be answered again. They go to the end. */
	private bringBack() {
		const now = Date.now();
		const back = this.items.filter((i) => {
			const c = i.grade ? this.plugin.data.cards[i.topic.id] : undefined;
			return !!c && (cardKind(c) === LEARNING || cardKind(c) === RELEARNING) && c.due <= now;
		});
		if (!back.length || this.items.some((i) => i.open)) return;
		for (const it of back) Object.assign(it, { grade: null, days: 0, open: false, answer: "", ai: null });
		this.items = [...this.items.filter((i) => !back.includes(i)), ...back];
		this.draw();
	}

	/** Draws again when no list is up, for example after settings change. */
	refresh(always = false) {
		if (always || !this.running) this.draw();
	}

	/** When a topic note is deleted, its question leaves the list. */
	fileGone(file: TFile) {
		const before = this.items.length;
		this.items = this.items.filter((i) => i.topic.file !== file || i.grade);
		if (this.items.length !== before) this.draw();
	}

	/** Puts the next question not written yet into your note. False when every one is in. */
	async writeNext(): Promise<boolean> {
		const next = this.items.find((i) => !i.file && !i.grade);
		if (!next) return false;
		await this.write(next);
		return true;
	}

	/** Checks the question you are writing: the one in the note you are in, else the first one written. */
	async checkCurrent(file: TFile | null): Promise<boolean> {
		const open = this.items.filter((i) => i.file && !i.grade && !i.open);
		const it = [...open].reverse().find((i) => i.file === file) ?? open[0] ?? this.items.find((i) => !i.grade && !i.open);
		if (!it) return false;
		await this.check(it);
		return true;
	}

	/** Opens the New card form at the top of the panel, with text in it when given. */
	/** The box a picture goes in: the last one you were in. */
	private picField: "a" | "b" = "a";

	/** A box in the New card form takes pictures you paste or drop in it. */
	private takeImages(box: HTMLTextAreaElement, field: "a" | "b") {
		const first = (list: FileList | null | undefined) => [...(list ?? [])].find((f) => f.type.startsWith("image/"));
		box.addEventListener("focus", () => (this.picField = field));
		box.addEventListener("paste", (e) => {
			const f = first(e.clipboardData?.files);
			if (!f) return;
			e.preventDefault();
			void this.putImage(field, f);
		});
		box.addEventListener("drop", (e) => {
			const f = first(e.dataTransfer?.files);
			if (!f) return;
			e.preventDefault();
			void this.putImage(field, f);
		});
	}

	/** Saves the picture where Obsidian puts attachments, and puts "![[name.png]]" in the box at the cursor. */
	private async putImage(field: "a" | "b", file: File) {
		const box = this.contentEl.querySelector<HTMLTextAreaElement>(`textarea[data-sw-field="${field}"]`);
		const cards = this.plugin.cardsPath();
		const ext = (file.name.split(".").pop() || file.type.split("/")[1] || "png").toLowerCase();
		const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
		try {
			const path = await this.app.fileManager.getAvailablePathForAttachment(`Card image ${stamp}.${ext}`, cards);
			const made = await this.app.vault.createBinary(path, await file.arrayBuffer());
			let link = this.app.fileManager.generateMarkdownLink(made, cards);
			if (!link.startsWith("!")) link = "!" + link;
			const old = field === "a" ? this.newA : this.newB;
			const at = box ? box.selectionStart : old.length;
			const end = box ? box.selectionEnd : old.length;
			const gap = at > 0 && !/\s$/.test(old.slice(0, at)) ? " " : "";
			const text = old.slice(0, at) + gap + link + old.slice(end);
			if (field === "a") this.newA = text;
			else this.newB = text;
			this.draw();
			const c = at + gap.length + link.length;
			this.focusNew(field, c, c);
		} catch (e) {
			new Notice("Could not save the picture: " + (e instanceof Error ? e.message : String(e)));
		}
	}

	/** The first picture in a card's text, as a src the side bar can show, and the text without it. */
	private textPicture(text: string): { src: string; rest: string } | null {
		const m = /!\[\[([^\]|#]+)[^\]]*\]\]|!\[[^\]]*\]\(([^)\s]+)\)/.exec(text);
		if (!m) return null;
		const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
		const target = m[1] ?? decodeURI(m[2] ?? "");
		if (/^https?:/.test(target)) return { src: target, rest };
		const f = this.app.metadataCache.getFirstLinkpathDest(target, this.plugin.cardsPath());
		return f ? { src: this.app.vault.getResourcePath(f), rest } : null;
	}

	/** Cloze: hides the part you picked in the sentence, and goes to the Cloze tab when you are on Card. */
	private hidePicked() {
		const a = this.contentEl.querySelector<HTMLTextAreaElement>('[data-sw-field="a"]');
		if (!a || !this.newKind || this.newKind === "quote") return;
		const r = hideAsCloze(a.value, a.selectionStart, a.selectionEnd);
		this.newA = r.text;
		if (this.newKind === "card") {
			this.newKind = "cloze";
			this.newB = "";
		}
		this.draw();
		this.focusNew("a", r.at, r.at);
	}

	newCard(kind: NewKind, a = "", b = "", backTo: WorkspaceLeaf | null = null) {
		this.newKind = kind;
		this.newA = a;
		this.newB = b;
		this.newMsg = "";
		if (backTo && backTo !== this.leaf) this.backTo = backTo;
		this.draw();
		this.focusNew("a");
	}

	/** Closes the New card form and goes back to the note you were in, with the cursor where it was. */
	private closeNew(goBack: boolean) {
		this.formKeys(false);
		this.newKind = null;
		this.newMsg = "";
		this.draw();
		const leaf = this.backTo;
		this.backTo = null;
		if (!goBack || !leaf || !leaf.view?.containerEl.isConnected) return;
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		if (leaf.view instanceof MarkdownView) leaf.view.editor.focus();
	}

	private focusNew(field: string, from?: number, to?: number) {
		const el = this.bodyEl.querySelector<HTMLTextAreaElement | HTMLInputElement>(`[data-sw-field="${field}"]`);
		if (!el) return;
		el.focus();
		if (from !== undefined) el.setSelectionRange(from, to ?? from);
	}

	private draw() {
		// A redraw must not take away the place you are typing in the New card form.
		const ae = activeDocument.activeElement as HTMLTextAreaElement | null;
		const field = ae && this.bodyEl?.contains(ae) ? ae.dataset.swField : undefined;
		const sel = field ? [ae!.selectionStart ?? 0, ae!.selectionEnd ?? 0] : null;
		// Nor your place in the list: emptying the box scrolls it to the top, so put it back.
		const top = this.bodyEl.scrollTop;
		// The row you were on (with the keyboard), to put the keyboard back on it.
		const onRow = ae && this.bodyEl.contains(ae) ? ae.closest<HTMLElement>(".sw-thing")?.dataset.swId : undefined;
		this.headEl.empty();
		this.bodyEl.empty();
		this.drawNew(this.bodyEl);
		this.drawRest();
		this.bodyEl.scrollTop = top;
		if (field && sel) this.focusNew(field, sel[0], sel[1]);
		else if (onRow) this.bodyEl.querySelector<HTMLElement>(`.sw-thing[data-sw-id="${CSS.escape(onRow)}"] > .sw-thing-head`)?.focus({ preventScroll: true });
	}

	private drawRest() {
		if (this.saved) return this.drawSaved(this.saved);
		if (!this.items.length) return this.drawIdle();
		const left = this.items.filter((i) => !i.grade).length;
		const top = this.drawTop(false);
		if (this.simple) {
			this.drawListMenu(top);
			const list = this.bodyEl.createDiv({ cls: "sw-list" });
			const shown = this.shownItems();
			for (const it of shown) this.drawThing(list, it);
			if (!shown.length && left) list.createDiv({ cls: "pane-empty", text: "Nothing here with this filter." });
		} else {
			this.bodyEl.createDiv({ cls: "sw-muted", text: left ? `${this.items.length - left} of ${this.items.length} done` : "Done" });
			this.items.forEach((it, n) => this.drawItem(it, n));
		}
		if (!left) this.drawDone();
	}

	/** The row of icon buttons at the top, the same as above the file list. */
	private drawTop(start: boolean): HTMLElement {
		const bar = this.headEl.createDiv({ cls: "nav-header" }).createDiv({ cls: "nav-buttons-container" });
		const btn = (icon: string, label: string, click: () => void, on = false) => {
			const b = bar.createDiv({ cls: "clickable-icon nav-action-button", attr: { "aria-label": label, role: "button", tabindex: "0" } });
			b.toggleClass("is-active", on);
			setIcon(b, icon);
			b.addEventListener("click", click);
			b.addEventListener("keydown", (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					click();
				}
			});
			return b;
		};
		if (start) btn("play", "Start writing", () => void this.plugin.startSession());
		else btn("list-restart", "Start a new list", () => void this.plugin.startSession(true));
		// Open every answered row at once, like "Expand all" above the file list.
		const done = this.items.filter((i) => i.grade && i.usage);
		if (!start && done.length) {
			const anyOpen = this.items.some((i) => i.open || i.peek);
			btn(anyOpen ? "chevrons-down-up" : "chevrons-up-down", anyOpen ? "Close all" : "Open all answered", () => {
				for (const i of this.items) {
					i.open = false;
					i.peek = !anyOpen && !!i.grade && !!i.usage;
				}
				this.draw();
			});
		}
		btn("square-plus", "New card", () => (this.newKind ? this.closeNew(false) : this.newCard("card")), !!this.newKind);
		btn("file-plus", "Add a note or folder to write about", () => this.plugin.openAdd());
		btn("book-a", "My words", () => new WordsModal(this.plugin).open());
		return bar;
	}

	/**
	 * "+ New card" at the top of the panel. Click it and it opens in place: Card or Quote, two boxes, and
	 * Add. It stays open for the next one. "Word" opens the word prompt.
	 */
	private drawNew(el: HTMLElement) {
		if (!this.newKind) return;
		const kind = this.newKind;
		const card = kind === "card";
		const cloze = kind === "cloze";
		const box = el.createDiv({ cls: "sw-new" });
		const tabs = box.createDiv({ cls: "sw-new-tabs", attr: { role: "tablist" } });
		const tab = (text: string, on: boolean, click: () => void) => {
			const t = tabs.createEl("button", { cls: "sw-new-tab", text, attr: { type: "button", role: "tab", "aria-selected": String(on) } });
			t.toggleClass("is-active", on);
			t.addEventListener("click", click);
		};
		tab("Card", card, () => card || this.newCard("card", this.newA, ""));
		tab("Cloze", cloze, () => cloze || this.newCard("cloze", this.newA, ""));
		tab("Quote", kind === "quote", () => kind === "quote" || this.newCard("quote", this.newA, ""));
		tab("Word…", false, () => new WordPrompt(this.plugin, this.newA.split(/\s+/).length <= 3 ? this.newA.trim() : "").open());
		const close = tabs.createEl("button", { cls: "clickable-icon sw-new-close", attr: { type: "button", "aria-label": "Close" } });
		setIcon(close, "x");
		close.addEventListener("click", () => this.closeNew(false));

		const mod = Platform.isMacOS ? "⌘" : "Ctrl+";
		const aText = card ? ["Front: a question or a term", "Front"] : cloze ? ["A sentence. Pick a part, then Hide it.", "Sentence"] : ["The quote", "Quote"];
		const a = box.createEl("textarea", { attr: { rows: cloze ? "3" : "2", "data-sw-field": "a", placeholder: aText[0], "aria-label": aText[1] } });
		a.value = this.newA;
		a.addEventListener("input", () => (this.newA = a.value));
		if (kind !== "quote") this.takeImages(a, "a");
		if (cloze) {
			const hide = box.createEl("button", { cls: "sw-new-hide", text: "Hide the part you picked", attr: { type: "button", "aria-label": `Hide the part you picked (${mod}Shift+C)` } });
			// Keep the pick in the sentence when you click the button.
			hide.addEventListener("mousedown", (e) => e.preventDefault());
			hide.addEventListener("click", () => this.hidePicked());
		} else {
			const b = card
				? box.createEl("textarea", { attr: { rows: "2", "data-sw-field": "b", placeholder: "Back: the answer", "aria-label": "Back" } })
				: box.createEl("input", { attr: { type: "text", "data-sw-field": "b", placeholder: "From: who said it, or where it is from", "aria-label": "From" } });
			b.value = this.newB;
			b.addEventListener("input", () => (this.newB = b.value));
			if (card) this.takeImages(b as HTMLTextAreaElement, "b");
		}
		if (card) {
			const lab = box.createEl("label", { cls: "sw-new-check" });
			const cb = lab.createEl("input", { attr: { type: "checkbox" } });
			cb.checked = this.newRev;
			cb.addEventListener("change", () => (this.newRev = cb.checked));
			lab.appendText("Also ask back to front");
		}

		const row = box.createDiv({ cls: "sw-new-row" });
		const add = row.createEl("button", { cls: "mod-cta", text: card ? "Add card" : cloze ? "Add cloze" : "Add quote", attr: { type: "button" } });
		if (kind !== "quote") {
			// A picture from a file. Paste (Ctrl+V) or drop one in a box works too.
			const pic = row.createDiv({ cls: "clickable-icon sw-new-pic", attr: { role: "button", tabindex: "0", "aria-label": "Add a picture" } });
			setIcon(pic, "image-plus");
			const input = row.createEl("input", { attr: { type: "file", accept: "image/*", hidden: "" } });
			pic.addEventListener("mousedown", (e) => e.preventDefault());
			pic.addEventListener("click", () => input.click());
			pic.addEventListener("keydown", (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					input.click();
				}
			});
			input.addEventListener("change", () => {
				const f = input.files?.[0];
				if (f) void this.putImage(this.picField, f);
			});
		}
		// The keys, until something was added: Ctrl+Enter adds, Esc goes back to your note.
		const hint = Platform.isMobile ? "" : cloze ? `${mod}Shift+C hides · ${mod}Enter adds` : `${mod}Enter to add · Esc to go back`;
		row.createSpan({ cls: "sw-new-msg", text: this.newMsg || hint, attr: { "aria-live": "polite" } });
		const submit = async () => {
			const x = this.newA.trim();
			const y = this.newB.trim();
			if (!x || (card && !y) || (cloze && !isCloze(x))) {
				this.newMsg = card ? "Write the front and the back." : cloze ? (x ? "Pick a part and hide it first." : "Write a sentence.") : "Write the quote.";
				this.draw();
				this.focusNew(card && x ? "b" : "a");
				return;
			}
			const ok = card ? this.plugin.addCardLine(x, y, this.newRev) : cloze ? this.plugin.addCloze(x) : this.plugin.addQuote(x, y);
			if (!(await ok)) return;
			this.newA = "";
			this.newB = "";
			this.newMsg = `Added to ${this.plugin.cardsPath()}.`;
			this.draw();
			this.focusNew("a");
		};
		add.addEventListener("click", () => void submit());
		this.formSubmit = () => void submit();
		box.addEventListener("focusin", () => this.formKeys(true));
		box.addEventListener("focusout", (e) => {
			// Only when focus leaves the form, not when it moves from Front to Back.
			if (!box.contains(e.relatedTarget as Node | null)) this.formKeys(false);
		});
	}

	private get simple(): boolean {
		return this.plugin.settings.style === "simple";
	}

	/** Simple: one line a thing. Click it to see what it really says, then say right or wrong. */
	private drawThing(list: HTMLElement, it: Item) {
		const row = list.createDiv({ cls: "sw-thing tree-item nav-file" });
		row.dataset.swId = it.topic.id;
		row.toggleClass("is-open", it.open);
		row.toggleClass("is-graded", !!it.grade);
		const head = row.createDiv({ cls: "sw-thing-head tree-item-self nav-file-title" });
		head.toggleClass("is-clickable", true);
		head.toggleClass("is-active", it.open);
		const img = this.cueImage(it.topic);
		// The arrow, like a file in Search: it opens to show what is under it.
		const arrow = head.createDiv({ cls: "tree-item-icon collapse-icon" });
		setIcon(arrow, "right-triangle");
		arrow.toggleClass("is-collapsed", !it.open && !(it.peek && it.usage));
		const cue = head.createDiv({ cls: "sw-thing-cue tree-item-inner nav-file-title-content" });
		// A picture note shows only its picture until you check it: the name would give it away.
		if (img && !it.open && !it.grade) cue.createEl("img", { attr: { src: img, alt: "A picture to write about" } });
		else {
			const text = it.topic.obsi ? it.topic.obsi.word : it.topic.title;
			// A card with a picture on the front shows the picture, and the words beside it.
			const pic = it.topic.obsi ? this.textPicture(text) : null;
			if (pic) {
				cue.createEl("img", { attr: { src: pic.src, alt: pic.rest || "A picture" } });
				if (pic.rest) cue.createSpan({ text: " " + pic.rest });
			} else cue.setText(text);
		}
		// Not due yet (only in "Everything"): when it is due, instead of its kind.
		const card = this.plugin.data.cards[it.topic.id];
		const later = !it.grade && !!card && !isNew(card) && card.due > dayEnd(Date.now());
		row.toggleClass("is-later", later);
		// Check my words: what AI said is the label, in its color. "Almost · 2d" when it is graded too.
		const u = it.usage?.found ? it.usage : null;
		const verdict = u ? (u.right ? "right" : u.almost ? "almost" : "wrong") : "";
		const label = u ? { right: "Right", almost: "Almost", wrong: "Wrong" }[verdict as "right"] + (it.grade ? ` · ${shortDays(it.days)}` : "") : it.grade ? `${gradeName(it.grade)} · ${shortDays(it.days)}` : later ? `in ${shortDays((card.due - Date.now()) / DAY)}` : kindLabel(it.topic, !!img);
		const flair = head.createDiv({ cls: "tree-item-flair-outer" }).createSpan({ cls: "sw-thing-kind tree-item-flair", text: label });
		if (verdict) flair.addClass(`sw-verdict-${verdict}`);
		{
			// Answered ones can be done again at once: the time shown is only when it is best to.
			head.setAttrs({ role: "button", tabindex: "0", "aria-expanded": String(it.open), "aria-label": it.open ? "Hide" : it.grade ? "Do it again" : "Check it" });
			const toggle = () => {
				if (it.open || it.peek) {
					it.open = false;
					it.peek = false;
					this.draw();
					return;
				}
				// Answered already, with an AI result: show the result, and keep the answer.
				if ((it.grade || this.saved?.items.includes(it)) && it.usage) {
					it.peek = true;
					this.draw();
					return;
				}
				if (it.grade) Object.assign(it, { grade: null, days: 0, answer: "", ai: null });
				void this.check(it);
			};
			head.addEventListener("click", toggle);
			head.addEventListener("keydown", (e) => {
				if (e.key !== "Enter" && e.key !== " ") return;
				e.preventDefault();
				toggle();
			});
		}
		// Right-click (or long-press on a phone): Delete, for words, cards, clozes and quotes.
		const o = it.topic.obsi;
		if (o && this.plugin.canDelete(o)) {
			head.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				const m = new Menu();
				// "I know it": it stops coming up. In My words, you can learn it again.
				const known = this.plugin.isKnown(o);
				m.addItem((i) =>
					i
						.setTitle(known ? "Learn it again" : "I know it")
						.setIcon(known ? "rotate-ccw" : "check-check")
						.onClick(() => void this.plugin.setKnown(o, !known).then(() => new Notice(known ? `"${itemTitle(o)}" comes up again.` : `"${itemTitle(o)}" will not come up now. Find it in My words.`))),
				);
				m.addItem((i) =>
					i
						.setTitle("Delete")
						.setIcon("trash-2")
						.setWarning(true)
						.onClick(() => void this.plugin.deleteItem(o)),
				);
				m.showAtMouseEvent(e);
			});
		}
		if (!it.open && !(it.peek && it.usage)) return;
		// One quiet box under the row, like the matches under a file in Search: a part for each thing.
		const box = row.createDiv({ cls: "sw-box" });
		this.drawUsage(box, it);
		if (!it.open) return;
		this.drawNote(box, it);
		if (it.answer.trim() && (this.plugin.ai.usable() || it.ai)) this.drawAi(box.createDiv({ cls: "sw-ai" }), it);
		this.drawGrades(box, it);
	}

	/** "Idea", "Picture", "Word", "Card" or "Quote". */
	private kindOf(it: Item): string {
		return kindLabel(it.topic, !!this.cueImage(it.topic));
	}

	/** The list as the menu says: one kind or all, sorted, maybe without the ones answered. */
	private shownItems(): Item[] {
		const s = this.plugin.settings;
		const kinds = new Set(this.items.map((i) => this.kindOf(i)));
		const kind = kinds.has(s.listKind) ? s.listKind : "";
		const list = this.items.filter((i) => (!kind || this.kindOf(i) === kind) && !(s.hideDone && i.grade));
		const card = (i: Item) => this.plugin.data.cards[i.topic.id];
		const name = (i: Item) => (i.topic.obsi ? i.topic.obsi.word : i.topic.title).toLowerCase();
		const by: Record<ListSort, (a: Item, b: Item) => number> = {
			// The list comes due first, so its own order is the due order.
			due: () => 0,
			name: (a, b) => name(a).localeCompare(name(b)),
			kind: (a, b) => this.kindOf(a).localeCompare(this.kindOf(b)),
			answered: (a, b) => (card(b)?.lastAt ?? 0) - (card(a)?.lastAt ?? 0),
		};
		const out = list.slice().sort(by[s.listSort] ?? by.due);
		return s.listDesc ? out.reverse() : out;
	}

	/** One small button at the top. It opens a menu: which kind, the sort, its direction, and hide answered. */
	private drawListMenu(top: HTMLElement) {
		const s = this.plugin.settings;
		// Every kind you have, not only the ones in this list: picking one builds a list of only that kind.
		const counts = this.plugin.kindCounts();
		const kinds = KIND_ORDER.filter((k) => counts.has(k));
		const kind = kinds.includes(s.listKind) ? s.listKind : "";
		const busy = !!kind || s.listSort !== "due" || s.listDesc || s.hideDone;
		const b = top.createDiv({ cls: "clickable-icon nav-action-button", attr: { role: "button", tabindex: "0", "aria-label": `Filter and sort: ${kind ? kind + "s" : "all"}` } });
		b.toggleClass("is-active", busy);
		setIcon(b, "list-filter");
		const set = (change: () => void) => {
			change();
			this.plugin.saveSoon();
			this.draw();
		};
		b.addEventListener("click", (e) => {
			const m = new Menu();
			const item = (section: string, title: string, on: boolean, change: () => void) =>
				m.addItem((i) => i.setSection(section).setTitle(title).setChecked(on).onClick(() => set(change)));
			const pickKind = (k: string) => {
				if (s.listKind === k) return;
				s.listKind = k;
				this.plugin.saveSoon();
				void this.plugin.rebuildList();
			};
			const total = [...counts.values()].reduce((a, b) => a + b, 0);
			m.addItem((i) => i.setSection("show").setTitle(`All (${total})`).setChecked(!kind).onClick(() => pickKind("")));
			for (const k of kinds) m.addItem((i) => i.setSection("show").setTitle(`${k}s (${counts.get(k)})`).setChecked(kind === k).onClick(() => pickKind(k)));
			const sorts: [ListSort, string][] = [["due", "Due first"], ["name", "Name"], ["kind", "Kind"], ["answered", "Last answered"]];
			for (const [k, t] of sorts) item("sort", t, s.listSort === k, () => (s.listSort = k));
			item("order", s.listSort === "name" || s.listSort === "kind" ? "A to Z" : "Normal order", !s.listDesc, () => (s.listDesc = false));
			item("order", s.listSort === "name" || s.listSort === "kind" ? "Z to A" : "Reversed", s.listDesc, () => (s.listDesc = true));
			item("more", "Hide answered", s.hideDone, () => (s.hideDone = !s.hideDone));
			m.showAtMouseEvent(e);
		});
	}

	/** The picture a topic note starts with. Null when it starts with words, or is not a note. */
	private cueImage(t: Topic): string | null {
		return t.file ? cueImage(this.app, t.file) : null;
	}

	/** The heading a thing gets in your note: its name, or "Picture 2" for a picture, so the name stays hidden. */
	private headingName(it: Item): string {
		if (!this.cueImage(it.topic)) return it.topic.obsi ? it.topic.obsi.word : it.topic.title;
		const pics = this.items.filter((i) => this.cueImage(i.topic));
		return pics.length > 1 ? `Picture ${pics.indexOf(it) + 1}` : "Picture";
	}

	/** The note you last wrote in: the newest open note that is not the thing's own note. */
	private lastNote(not: TFile | null): MarkdownView | null {
		const views = this.app.workspace
			.getLeavesOfType("markdown")
			.map((l) => l.view)
			.filter((v): v is MarkdownView => v instanceof MarkdownView && !!v.file && v.file !== not);
		const time = (v: MarkdownView) => (v.leaf as unknown as { activeTime?: number }).activeTime ?? 0;
		return views.sort((a, b) => time(b) - time(a))[0] ?? null;
	}

	/** Simple: what you wrote about a thing, for AI. The part under its heading in the note you last wrote in. */
	private writingAbout(it: Item): string {
		const view = this.lastNote(it.topic.file);
		return view ? sectionUnder(view.editor.getValue(), this.headingName(it)) : "";
	}

	/**
	 * Puts a heading for the next thing with no heading yet into the note, on its own line at the cursor,
	 * with the cursor under it. Guided: puts the next question in instead. False when every one has one.
	 */
	async headingForNext(view: MarkdownView): Promise<boolean> {
		if (!this.simple) return this.writeNext();
		const editor = view.editor;
		const next = this.items.find((i) => !i.grade && headingLine(editor.getValue().split("\n"), this.headingName(i)) < 0);
		if (!next) return false;
		const cur = editor.getCursor();
		const line = editor.getLine(cur.line);
		// An empty line: the heading goes on it. Else on a new line after this one, with a blank line between.
		const from = line.trim() ? { line: cur.line, ch: line.length } : { line: cur.line, ch: 0 };
		const head = `${line.trim() ? "\n\n" : ""}## ${this.headingName(next)}\n`;
		editor.replaceRange(head, from, { line: cur.line, ch: line.length });
		editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + head.length));
		editor.focus();
		return true;
	}

	private drawIdle() {
		const { due, fresh, total } = this.plugin.counts();
		this.drawTop(due + fresh > 0);
		if (total && this.simple) this.drawListMenu(this.headEl.querySelector<HTMLElement>(".nav-buttons-container") ?? this.headEl);
		const el = this.bodyEl.createDiv({ cls: "pane-empty sw-idle" });
		if (!total) {
			el.createDiv({ text: "Nothing to write about yet. Add a note or a folder, or right-click one in the file list." });
			this.drawAdd(el, false);
			return;
		}
		const next = this.plugin.nextDueLabel();
		el.createDiv({ text: due ? `${plural(due, "topic")} to write about.` : fresh ? "Nothing due. New topics are waiting." : `Nothing to write now.${next ? ` Next: ${next}.` : ""}` });
		if (due || fresh) {
			const b = el.createEl("button", { text: "Start", attr: { type: "button" } });
			b.addEventListener("click", () => void this.plugin.startSession());
		}
	}

	/** "Add a note or folder…": a big button when there is nothing yet, else a quiet link at the end. */
	private drawAdd(el: HTMLElement, big: boolean) {
		const b = el.createEl("button", { cls: big ? "mod-cta" : "", attr: { type: "button" } });
		b.createSpan({ text: "Add a note or folder…" });
		b.addEventListener("click", () => this.plugin.openAdd());
	}

	private drawDone() {
		const el = this.bodyEl.createDiv({ cls: "pane-empty sw-idle" });
		el.createDiv({ text: `Done. You wrote about ${plural(this.items.length, "topic")}.` });
		const { due, fresh } = this.plugin.counts();
		if (due || fresh) {
			const more = el.createEl("button", { text: "Write more", attr: { type: "button" } });
			more.addEventListener("click", () => void this.plugin.startSession());
		} else {
			const next = this.plugin.nextDueLabel();
			if (next) el.createEl("p", { cls: "sw-muted", text: `Next topic: ${next}.` });
		}
	}

	private drawItem(it: Item, n: number) {
		const card = this.bodyEl.createDiv({ cls: "sw-item" });
		card.toggleClass("is-open", it.open);
		card.toggleClass("is-graded", !!it.grade);
		const top = card.createDiv({ cls: "sw-item-top" });
		top.createSpan({ cls: "sw-item-num", text: String(n + 1) });
		top.createDiv({ cls: "sw-prompt", text: it.prompt.text });

		if (it.grade) {
			const done = card.createDiv({ cls: "sw-item-graded" });
			setIcon(done.createSpan({ cls: "sw-item-icon" }), "check");
			done.createSpan({ text: `${gradeName(it.grade)} · back in ${daysLabel(it.days)}` });
			return;
		}
		if (!it.open) {
			if (it.file) card.createDiv({ cls: "sw-item-where", text: `In ${it.file.basename}` });
			const row = card.createDiv({ cls: "sw-row" });
			if (!it.file) {
				const w = row.createEl("button", { text: "Write", attr: { type: "button", "aria-label": "Put this question in your note" } });
				w.addEventListener("click", () => void this.write(it));
			}
			const c = row.createEl("button", { cls: it.file ? "mod-cta" : "", text: "Check", attr: { type: "button" } });
			const key = this.plugin.keyLabel("check-answer");
			if (key && it.file && !Platform.isMobile) c.createSpan({ cls: "sw-key", text: key });
			c.addEventListener("click", () => void this.check(it));
			if (it.file) {
				const s = row.createEl("button", { cls: "sw-link-btn", text: "Skip", attr: { type: "button" } });
				s.addEventListener("click", () => void this.skip(it));
			}
			return;
		}
		this.drawNote(card, it);
		if (it.answer.trim() && (this.plugin.ai.usable() || it.ai)) this.drawAi(card.createDiv({ cls: "sw-ai" }), it);
		this.drawGrades(card, it);
	}

	private drawNote(wrap: HTMLElement, it: Item) {
		const box = wrap.createDiv({ cls: "sw-note" });
		// Simple: no head. The text shows on its own, and "Open note" sits beside Right and Wrong.
		if (this.simple) {
			const body = box.createDiv({ cls: "sw-note-body markdown-rendered" });
			// An Obsi thing: the row shows the front, so only the back and where it is from show here.
			const text = it.topic.file ? noteBody(it.noteText) || "_(This note is empty.)_" : it.topic.obsi ? answerText(it.topic.obsi, this.plugin.wordInfo(it.topic.obsi)) : it.noteText;
			void MarkdownRenderer.render(this.app, text, body, it.topic.file?.path ?? this.plugin.cardsPath(), this);
			return;
		}
		const head = box.createDiv({ cls: "sw-note-head" });
		head.createSpan({ cls: "sw-note-title", text: it.topic.file ? it.topic.title : obsiLabel(it.topic.obsi) });
		const file = it.topic.file;
		if (file) {
			const open = head.createEl("a", { cls: "sw-open", text: "Open note", href: "#" });
			open.addEventListener("click", (e) => {
				e.preventDefault();
				void this.app.workspace.getLeaf(Keymap.isModEvent(e) || "tab").openFile(file);
			});
		}
		// An Obsi item is short, so it always shows. A note shows when Settings says.
		if (file && !this.plugin.settings.showNote) return;
		const body = box.createDiv({ cls: "sw-note-body markdown-rendered" });
		void MarkdownRenderer.render(this.app, noteBody(it.noteText) || "_(This note is empty.)_", body, file?.path ?? "", this);
	}

	private drawAi(el: HTMLElement, it: Item) {
		el.empty();
		const c = it.ai;
		if (c) {
			const head = el.createDiv({ cls: "sw-ai-head-line" });
			head.createSpan({ text: "AI suggests " });
			head.createSpan({ cls: "sw-ai-grade", text: gradeName(c.grade) });
			const list = (lines: string[], icon: string, cls: string) => {
				if (!lines.length) return;
				const ul = el.createEl("ul", { cls: "sw-ai-list " + cls });
				for (const l of lines) {
					const li = ul.createEl("li");
					setIcon(li.createSpan({ cls: "sw-ai-icon" }), icon);
					li.createSpan({ text: l });
				}
			};
			list(c.right, "check", "is-right");
			list(c.missed, "x", "is-missed");
			return;
		}
		if (it.aiBusy) {
			el.createDiv({ cls: "sw-muted", text: "Checking…" });
			return;
		}
		const b = el.createEl("button", { cls: "sw-link-btn", text: "Check with AI", attr: { type: "button" } });
		b.addEventListener("click", () => void this.askAi(it));
		if (this.plugin.ai.lastError) el.createDiv({ cls: "sw-error", text: this.plugin.ai.lastError });
	}

	/** "Did you have it right?" with two buttons. The days until it comes back show on hover. */
	private drawGrades(wrap: HTMLElement, it: Item) {
		const days = preview(this.plugin.data.cards[it.topic.id], this.plugin.sharedId(it.topic), Date.now());
		const row = wrap.createDiv({ cls: "sw-answer", attr: { role: "group", "aria-label": "Did you have it right?" } });
		const btn = (g: Grade, icon: string) => {
			const b = row.createEl("button", { cls: "sw-answer-btn", attr: { type: "button", title: `Back in ${daysLabel(days[g])}`, "aria-label": `${gradeName(g)}, back in ${daysLabel(days[g])}` } });
			setIcon(b.createSpan({ cls: "sw-answer-icon" }), icon);
			b.createSpan({ text: gradeName(g) });
			if (it.ai && (it.ai.grade >= RIGHT) === (g === RIGHT)) b.addClass("is-suggested");
			if (g === RIGHT) b.addClass("sw-default");
			b.addEventListener("click", () => this.grade(it, g));
		};
		btn(RIGHT, "check");
		btn(WRONG, "x");
		const file = it.topic.file;
		if (file && this.simple) {
			const open = row.createEl("a", { cls: "sw-open", text: "Open note", href: "#" });
			open.addEventListener("click", (e) => {
				e.preventDefault();
				void this.app.workspace.getLeaf(Keymap.isModEvent(e) || "tab").openFile(file);
			});
		}
	}

	/** Puts the question into your note, with the cursor under it. */
	private async write(it: Item) {
		try {
			const { file, marker } = await insertQuestion(this.app, this.plugin.settings, it.topic, it.prompt.text);
			it.file = file;
			it.marker = marker;
			this.draw();
		} catch (e) {
			new Notice("Could not put the question in a note: " + (e instanceof Error ? e.message : String(e)));
		}
	}

	/** Reads what you wrote under the question, then shows what the topic really says. */
	private async check(it: Item) {
		if (it.grade) return;
		for (const o of this.items) o.open = false;
		it.answer = this.simple ? this.writingAbout(it) : it.file ? answerRegion(await liveText(this.app, it.file), it.marker) : "";
		if (it.topic.obsi) await this.plugin.fillMeaning(it.topic.obsi);
		const raw = it.topic.file ? await this.app.vault.cachedRead(it.topic.file) : "";
		it.noteText = it.topic.file ? (it.topic.part ? sectionUnder(raw, it.topic.part) : raw) : it.topic.obsi ? itemText(it.topic.obsi) : "";
		it.ai = it.answer ? this.plugin.ai.kept(it.prompt.text, it.noteText, it.answer) : null;
		it.open = true;
		this.draw();
		// Keys 1 (wrong) and 2 (right) work in the side bar. Focus moves here, so they do not type in the note.
		await this.app.workspace.revealLeaf(this.leaf);
		this.bodyEl.querySelector<HTMLButtonElement>(".is-open .sw-default")?.focus({ preventScroll: true });
		this.bodyEl.querySelector(".is-open")?.scrollIntoView({ block: "nearest" });
		if (!it.ai && it.answer && this.plugin.settings.ai.auto && this.plugin.ai.usable()) void this.askAi(it);
	}

	private async askAi(it: Item) {
		if (it.aiBusy || !it.answer) return;
		it.aiBusy = true;
		this.draw();
		it.ai = await this.plugin.ai.checkAnswer(it.prompt.text, it.noteText, it.answer);
		it.aiBusy = false;
		this.draw();
		this.bodyEl.querySelector<HTMLButtonElement>(".is-open .sw-default")?.focus({ preventScroll: true });
	}

	/** The words and cards in the list that are not answered yet, for Check my words. */
	/** The words Check my words found used wrong or almost right: they go first in a new list. */
	missedIds(): string[] {
		return this.items.filter((i) => i.usage?.found && !i.usage.right).map((i) => i.topic.id);
	}

	listItems(): ObsiItem[] {
		return this.items.filter((i) => !i.grade && i.topic.obsi).map((i) => i.topic.obsi as ObsiItem);
	}

	/**
	 * Check my words: AI's answer goes under each word's row. With `markWrong`, a word used wrong is graded
	 * Wrong, as if you pressed Wrong. Gives the words that were marked.
	 */
	showUsage(checks: { id: string; check: WordCheck }[], markWrong: boolean, markRight: boolean): { right: string[]; almost: string[]; wrong: string[] } {
		const marked = { right: [] as string[], almost: [] as string[], wrong: [] as string[] };
		for (const { id, check } of checks) {
			const it = this.items.find((i) => i.topic.id === id);
			if (!it) continue;
			it.usage = check;
			if (markRight && check.found && check.almost && !it.grade) {
				// Close: it counts as practice, but as hard.
				it.open = true;
				this.grade(it, HARD);
				marked.almost.push(check.word);
			} else if (markWrong && check.found && !check.right && !check.almost) {
				// Used wrong again: it counts again, even when it was answered a moment ago.
				if (it.grade) Object.assign(it, { grade: null, days: 0 });
				it.open = true;
				this.grade(it, WRONG);
				marked.wrong.push(check.word);
			} else if (markRight && check.found && check.right && !it.grade) {
				// Writing with the word is the practice: used right counts as right.
				it.open = true;
				this.grade(it, RIGHT);
				marked.right.push(check.word);
			}
		}
		// The words you used come first, together: not mixed with ones you did not use.
		const used = (i: Item) => (i.usage?.found ? 0 : 1);
		this.items.sort((a, b) => used(a) - used(b));
		this.draw();
		this.bodyEl.querySelector(".sw-usage")?.closest(".sw-thing")?.scrollIntoView({ block: "nearest" });
		return marked;
	}

	/**
	 * A paragraph checked before: its results on a page of their own, open. The list you work on is kept
	 * as it is; Back goes to it.
	 */
	showSaved(turns: Turn[], checks: { id: string; check: WordCheck }[], at: number, onLeave: () => void) {
		const by = new Map(checks.map((c) => [c.id, c.check]));
		const items: Item[] = turns.map((t) => {
			const c = by.get(t.topic.id);
			return { ...t, file: null, marker: "", open: false, answer: "", noteText: "", ai: null, aiBusy: false, grade: null, days: 0, usage: c, peek: !!c?.found };
		});
		const used = (i: Item) => (i.usage?.found ? 0 : 1);
		items.sort((a, b) => used(a) - used(b));
		this.saved = { items, at, onLeave };
		this.draw();
		this.bodyEl.scrollTop = 0;
	}

	/** Back to the list from a saved paragraph. */
	leaveSaved() {
		if (!this.saved) return;
		this.saved.onLeave();
		this.saved = null;
		this.draw();
	}

	private drawSaved(s: NonNullable<SessionView["saved"]>) {
		const bar = this.headEl.createDiv({ cls: "nav-header" }).createDiv({ cls: "nav-buttons-container" });
		const back = bar.createDiv({ cls: "clickable-icon nav-action-button", attr: { "aria-label": "Back to my list", role: "button", tabindex: "0" } });
		setIcon(back, "arrow-left");
		back.addEventListener("click", () => this.leaveSaved());
		back.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			this.leaveSaved();
		});
		const days = Math.floor((Date.now() - s.at) / DAY);
		this.bodyEl.createDiv({ cls: "sw-muted sw-saved-title", text: `This paragraph, checked ${days < 1 ? "today" : days < 2 ? "yesterday" : days + " days ago"}` });
		const list = this.bodyEl.createDiv({ cls: "sw-list" });
		for (const it of s.items) this.drawThing(list, it);
	}

	/** What AI said about how you used the word, under its row. */
	private drawUsage(row: HTMLElement, it: Item) {
		const c = it.usage;
		if (!c) return;
		// Quiet, like a search result under a file: the label on the right says right or wrong.
		const box = row.createDiv({ cls: "sw-usage" });
		if (c.found) box.addClass(c.right ? "is-right" : c.almost ? "is-almost" : "is-wrong");
		const hide = box.createEl("button", { cls: "clickable-icon sw-usage-close", attr: { type: "button", "aria-label": "Hide this" } });
		setIcon(hide, "x");
		hide.addEventListener("click", (e) => {
			e.stopPropagation();
			it.usage = undefined;
			this.draw();
		});
		if (!c.found) {
			box.createDiv({ cls: "sw-usage-why", text: "Not in that paragraph." });
			return;
		}
		if (c.why) box.createDiv({ cls: "sw-usage-why", text: c.why });
		const line = (label: string, text: string) => {
			box.createDiv({ cls: "sw-usage-label", text: label });
			box.createDiv({ cls: "sw-usage-value", text });
		};
		if (c.spelling) line("Spelling", c.spelling);
		if (c.fix) line("Fixed", c.fix);
		if (c.instead && c.instead.toLowerCase() !== c.word.toLowerCase()) line("Or use", c.instead);
		// AI gave no good example: use the one from the dictionary, if there is one.
		const example = c.example || this.plugin.data.dict[c.word.toLowerCase()]?.example || "";
		if (example) line("Example", example);
	}

	private grade(it: Item, g: Grade) {
		if (it.grade || !it.open) return;
		it.days = this.plugin.grade(it.topic, it.prompt.kind, g);
		it.grade = g;
		it.open = false;
		this.draw();
		if (!this.running) this.plugin.sessionDone();
	}

	/** Skips a question you put in the note. An empty question is taken out of the note again. */
	private async skip(it: Item) {
		if (it.file) {
			const marker = it.marker;
			await changeText(this.app, it.file, (d) => removeEmptyBlock(d, marker));
		}
		this.items = this.items.filter((i) => i !== it);
		this.draw();
	}

	private onKey(e: KeyboardEvent) {
		const it = this.items.find((i) => i.open);
		if (!it || e.ctrlKey || e.metaKey || e.altKey || !/^[12]$/.test(e.key)) return;
		const tag = (e.target as HTMLElement | null)?.tagName;
		if (tag === "INPUT" || tag === "TEXTAREA") return;
		e.preventDefault();
		this.grade(it, e.key === "1" ? WRONG : RIGHT);
	}
}

/** The small word beside a thing in the simple list. */
export function kindLabel(t: Topic, picture: boolean): string {
	if (picture) return "Picture";
	if (!t.obsi) return "Idea";
	return obsiKind(t.obsi);
}

function obsiKind(o: ObsiItem): string {
	if (o.full) return "Cloze";
	return o.kind === "word" ? "Word" : o.kind === "card" ? "Card" : o.kind === "highlight" ? "Highlight" : "Quote";
}

/** "Word · Dune", "Card", "Quote · Socrates". */
function obsiLabel(o: ObsiItem | null): string {
	if (!o) return "";
	const what = obsiKind(o);
	return o.source ? `${what} · ${o.source}` : what;
}
