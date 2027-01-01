// The side bar. It lists today's questions. You write them in your own note, with your own headings.
// Then you check each one here: what the topic really says, AI's check if you use it, and a grade.
import { type HoverParent, type HoverPopover, ItemView, Keymap, MarkdownRenderer, MarkdownView, Menu, Notice, Platform, Scope, setIcon, setTooltip, TFile, type WorkspaceLeaf } from "obsidian";
import { wireLinks } from "./links";
import type SpacedWritingPlugin from "./main";
import type { GradeBefore } from "./main";
import { DAY, dayEnd, daysLabel, isMissed, isNew, kindOf as cardKind, LEARNING, preview, RELEARNING, shortDays, type Grade } from "./fsrs";
import { answerText, itemText, itemTitle, type ObsiItem } from "./obsi";
import { WordsModal } from "./wordsModal";
import type { Prompt } from "./prompts";
import type { AiCheck, ListSort } from "./settings";
import type { WordCheck } from "./ai";
import { paragraphAt, sectionAt, usesIn } from "./wordCheck";
import { headingFits, shortName, topicFor, wholeMeaning } from "./text";
import { answerRegion, headingLine, imageEmbeds, noteBody, plural, removeEmptyBlock, sectionUnder } from "./text";
import { quoteBlock } from "./films";
import { agoLabel } from "./cite";
import { dayName, dueText } from "./when";
import { changeText, cueImage, insertFilmHeading, insertQuestion, liveText, openFilmHeading } from "./vaultParts";

export const VIEW_TYPE = "spaced-writing-panel";

/** The kinds, in the order the filter menu shows them. */
export const KIND_ORDER = ["Idea", "Picture", "Word", "Card", "Cloze", "Quote", "Highlight"];

/** Two answers only. Wrong is FSRS "Again", right is "Good". Key 1 is wrong, key 2 is right. */
const WRONG: Grade = 1;
const RIGHT: Grade = 3;
/** Almost right: you practised it, but it was hard. */
const HARD: Grade = 2;
const gradeName = (g: Grade) => (g >= RIGHT ? "Right" : g === HARD ? "Almost" : "Wrong");

/** Something to write about: a topic note, or a word, card or quote from the Obsi apps. */
export interface Topic {
	/** The key for its schedule: the note path, or "obsi:<word>". */
	id: string;
	title: string;
	file: TFile | null;
	obsi: ObsiItem | null;
	/** One heading of the note: only the text under it is checked. */
	part?: string;
	/** From the example note: its row has an example mark. */
	example?: boolean;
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
	/** AI picked the grade: how it was before, so you can change it. */
	aiBefore?: GradeBefore;
	/** How the card was before this list graded it: so the grade can still be changed, as long as it is in the list. */
	undo?: GradeBefore;
	/** Checked from your writing in the note (not opened by a click in the side bar). */
	fromNote?: boolean;
	/** When you last used it: answered it, checked writing against it, or used the word. Newest is at the top. */
	usedAt?: number;
}

export class SessionView extends ItemView implements HoverParent {
	/** Page preview of a link on a card. */
	hoverPopover: HoverPopover | null = null;
	private items: Item[] = [];
	/** A paragraph checked before, shown on its own page. Null: the list. */
	private saved: { items: Item[]; at: number; onLeave: () => void } | null = null;
	private headEl!: HTMLElement;
	private bodyEl!: HTMLElement;
	constructor(
		leaf: WorkspaceLeaf,
		private plugin: SpacedWritingPlugin,
	) {
		super(leaf);
		// Keys 1 (wrong) and 2 (right) belong to this pane's own key scope. Obsidian asks it first, while the
		// pane is active, so another plugin cannot take the number first (Sidebar Jump reads it as a count).
		this.scope = new Scope(this.app.scope);
		for (const key of ["1", "2"]) this.scope.register([], key, (e) => (this.gradeKey(e) ? false : undefined));
		// The same, said in the page for Sidebar Jump: the number keys are this pane's grades, never a count (3j).
		this.containerEl.setAttr("data-sidebar-jump-own-keys", "digits");
		// Enter and Space on a button or link the keyboard is on (Right, Open note, Write more) press that one,
		// not the row another plugin has its ring on.
		for (const key of ["Enter", " "]) this.scope.register([], key, (e) => (this.pressFocused(e) ? false : undefined));
		// x on a word, highlight or quote row deletes it, as in Excalidraw Hotkeys. Undo is in the notice.
		// A topic note is never deleted from here.
		this.scope.register([], "x", (e) => {
			const head = e.target as HTMLElement | null;
			if (!head?.matches(".sw-thing-head") || !this.contentEl.contains(head)) return;
			const id = head.closest<HTMLElement>("[data-sw-id]")?.dataset.swId;
			const o = this.items.find((i) => i.topic.id === id)?.topic.obsi;
			if (!o || !this.plugin.canDelete(o)) return;
			void this.plugin.deleteItem(o);
			return false;
		});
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
		// Sidebar Jump scrolls this box, not the pane: its rows are Obsidian's own tree rows, which it drives as they are.
		this.bodyEl = root.createDiv({ cls: "sw-panel-body", attr: { "data-sidebar-jump-scroll": "" } });
		this.registerDomEvent(root, "keydown", (e) => this.onKey(e));
		// A card in its 1 or 10 minute learning step comes back into this list when it is due.
		this.registerInterval(window.setInterval(() => this.bringBack(), 20 * 1000));
		// When you go on to another heading, the topics you are done with go to the bottom.
		this.registerInterval(window.setInterval(() => this.watchHeading(), 700));
		this.draw();
	}

	async onClose() {
		this.contentEl.empty();
	}

	/** The heading the cursor was under, the last time we looked. */
	private lastHeading: string | null = null;
	/** The topic you work on now: it stays on top until you go to another heading, or another note. */
	private current: string | null = null;
	/** The note the current topic is from: in another note, nothing is on top. */
	private currentFile: string | null = null;
	/**
	 * The order of the rows as last drawn. It stays until you do something that should move them: a new
	 * list, a check, another heading, a new word in your section, or a change in the menu. A grade, the
	 * mouse and the clock never move a row: only its label changes.
	 */
	private held: string[] | null = null;
	/** When a menu of this panel last closed: the Escape that closed it does nothing more. */
	private menuHidAt = 0;
	/** When a row's menu last opened, and whether it is still open. */
	private menuAt = 0;
	private menuUp = false;
	/** The words used in the section under your cursor, in the order you used them. They are on top. */
	private sectionIds: string[] = [];
	/** The section text those words came from, so they are found again only when it changes. */
	private sectionText: string | null = null;

	/**
	 * After a check: the words you checked go where they will stay (with the words of your section) now,
	 * not to the bottom first and back to the top when the note is still.
	 */
	private placeChecked() {
		this.held = null;
		const editor = this.app.workspace.getActiveViewOfType(MarkdownView)?.editor;
		if (!editor || !this.plugin.settings.listFollow) return;
		this.sectionText = null;
		this.followSection(editor);
	}

	/** The words of the section under the cursor go on top, in the order they are in your text. */
	private followSection(editor: MarkdownView["editor"]): boolean {
		const sec = sectionAt(editor);
		const text = sec.line >= 0 ? sec.text : paragraphAt(editor);
		if (text === this.sectionText) return false;
		this.sectionText = text;
		const byWord = new Map<string, Item>();
		for (const i of this.items) if (i.topic.obsi?.kind === "word" && !i.topic.obsi.full) byWord.set(i.topic.obsi.word, i);
		const ids: string[] = [];
		if (text && byWord.size) {
			for (const u of usesIn(text, [...byWord.keys()], 200)) {
				const id = byWord.get(u.word)?.topic.id;
				if (id && !ids.includes(id)) ids.push(id);
			}
		}
		if (ids.join("\n") === this.sectionIds.join("\n")) return false;
		this.sectionIds = ids;
		return true;
	}

	/** How long the note was, the last time we looked: a change means an edit, not a move. */
	private lastSize: number | null = null;

	/**
	 * The topic under the cursor is the current one: it is on top of the list while the cursor is under its
	 * heading, also when you come back to it. Under another heading, it goes back down with the done ones.
	 */
	private watchHeading() {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view) return;
		// In another note, the topic of the last one is not on top any more.
		if (this.current && view.file?.path !== this.currentFile) {
			this.current = null;
			this.currentFile = null;
			this.markCurrent();
			if (this.simple && this.plugin.settings.listFollow) this.reorder();
		}
		const editor = view.editor;
		const size = editor.getValue().length;
		const { heading, at } = this.headingAbove(view);
		const key = `${view.file?.path ?? ""}#${at}:${heading}`;
		const edited = this.lastSize !== null && this.lastSize !== size;
		this.lastSize = size;
		// Not while you type: once the note is still, the words of this section go on top.
		if (!edited && this.simple && this.plugin.settings.listFollow && this.plugin.settings.listSort === "due" && this.followSection(editor)) this.reorder();
		// The note is changing (you type, or a check colors your words): look again once it is still.
		if (edited || key === this.lastHeading) return;
		this.lastHeading = key;
		const it = this.fitting(heading);
		// A heading with no topic (Links, Vocab): the topic you were on stays on top.
		if (!it || it.topic.id === this.current) return;
		// The topic you leave closes, when it came from your writing. A word you review in the side bar stays.
		const left = this.items.find((i) => i.topic.id === this.current);
		if (left?.fromNote) left.open = false;
		this.current = it.topic.id;
		this.currentFile = view.file?.path ?? null;
		this.markCurrent();
		// No answer in the list, but this was checked before: that answer comes back, with no new AI call.
		if (!it.ai && !it.grade) {
			void this.plugin.restoreCheck(editor, it.topic.id).then((shown) => {
				if (!shown && this.simple) this.reorder();
			});
			return;
		}
		// Back on a topic that has a result: open it, so you see the result again.
		if (it.ai || it.usage || it.grade) {
			for (const o of this.items) o.open = false;
			it.open = true;
			it.fromNote = true;
		}
		if (this.simple) this.reorder();
	}

	/** The heading above the cursor in a note, and its line (-1: none). */
	private headingAbove(view: MarkdownView): { heading: string; at: number } {
		const editor = view.editor;
		for (let n = editor.getCursor().line; n >= 0; n--) {
			const m = /^#{1,6}\s+(.*)$/.exec(editor.getLine(n));
			if (m) return { heading: m[1].trim(), at: n };
		}
		return { heading: "", at: -1 };
	}

	/** The thing in the list a heading is about. */
	private fitting(heading: string): Item | undefined {
		const fits = heading ? this.items.filter((i) => headingFits(heading, { title: i.topic.obsi ? i.topic.obsi.word : i.topic.title, part: i.topic.part, file: i.topic.file?.basename, obsi: !!i.topic.obsi })) : [];
		// A linked heading fits one topic. A plain one can fit a few: a note's topic before a word, then the one used last.
		return fits.sort((a, b) => Number(!!a.topic.obsi) - Number(!!b.topic.obsi) || (b.usedAt ?? 0) - (a.usedAt ?? 0))[0];
	}

	/** You did something that should move the rows: they go into their order now. */
	private reorder() {
		this.held = null;
		this.draw();
	}

	/** You worked on this topic just now: it is the current one, and later it goes to the bottom. */
	private markUsed(it: Item) {
		it.usedAt = Date.now();
		this.current = it.topic.id;
		this.currentFile = this.app.workspace.getActiveViewOfType(MarkdownView)?.file?.path ?? null;
		this.markCurrent();
	}

	/** The row of the topic you write about now carries the mark Sidebar Jump starts at. No redraw. */
	private markCurrent() {
		for (const row of Array.from(this.bodyEl.querySelectorAll<HTMLElement>("[data-sw-id]"))) {
			const stop = row.hasClass("sw-item") ? row : row.querySelector(".sw-thing-head");
			stop?.toggleAttribute("data-sidebar-jump-current", row.dataset.swId === this.current);
		}
	}

	/** A list is up and not every question is graded. */
	get running(): boolean {
		return this.items.some((i) => !i.grade);
	}

	/** The list was built by itself once since the last list. */
	private autoTried = false;

	/** Shows today's questions. */
	start(turns: Turn[]) {
		this.autoTried = false;
		this.held = null;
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
			const c = i.grade && !i.open && !i.peek ? this.plugin.data.cards[i.topic.id] : undefined;
			return !!c && (cardKind(c) === LEARNING || cardKind(c) === RELEARNING) && c.due <= now;
		});
		// Not while you answer one: the list would move under you.
		if (!back.length || this.items.some((i) => i.open && !i.grade)) return;
		for (const it of back) Object.assign(it, { grade: null, days: 0, open: false, answer: "", ai: null, undo: undefined, aiBefore: undefined, usedAt: undefined });
		this.items = [...this.items.filter((i) => !back.includes(i)), ...back];
		this.draw();
	}

	/** Draws the same list again. No row moves. */
	redraw() {
		this.draw();
	}

	/** Draws again when no list is up, for example after settings change. */
	refresh(always = false) {
		if (always) this.held = null;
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
		// Simple: the one whose heading the cursor is under, as when you click its row.
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		const here = this.simple && view ? this.fitting(this.headingAbove(view).heading) : undefined;
		if (here && !here.grade && !here.open) {
			await this.check(here);
			return true;
		}
		// Checked already (it opens by itself when you come back under its heading): show it, with the keyboard on it.
		if (here) {
			if (!here.open && !here.peek) this.toggleThing(here);
			await this.app.workspace.revealLeaf(this.leaf);
			const row = this.bodyEl.querySelector<HTMLElement>(`[data-sw-id="${CSS.escape(here.topic.id)}"]`);
			if (!Platform.isMobile) (row?.querySelector<HTMLElement>(".sw-box button") ?? row?.querySelector<HTMLElement>(".sw-thing-head"))?.focus({ preventScroll: true });
			row?.scrollIntoView({ block: "nearest" });
			return true;
		}
		const open = this.items.filter((i) => i.file && !i.grade && !i.open);
		const it = [...open].reverse().find((i) => i.file === file) ?? open[0] ?? this.items.find((i) => !i.grade && !i.open);
		if (!it) return false;
		await this.check(it);
		return true;
	}

	/** The first picture in a card's text, as a src the side bar can show, and the text without it. */
	private textPicture(text: string, from?: string): { src: string; rest: string } | null {
		const m = /!\[\[([^\]|#]+)[^\]]*\]\]|!\[[^\]]*\]\(([^)\s]+)\)/.exec(text);
		if (!m) return null;
		const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
		const target = m[1] ?? decodeURI(m[2] ?? "");
		if (/^https?:/.test(target)) return { src: target, rest };
		const f = this.app.metadataCache.getFirstLinkpathDest(target, from ?? this.plugin.cardsPath());
		return f ? { src: this.app.vault.getResourcePath(f), rest } : null;
	}

	private draw() {
		const ae = activeDocument.activeElement as HTMLElement | null;
		// Nor your place in the list: emptying the box scrolls it to the top, so put it back.
		const top = this.bodyEl.scrollTop;
		// The row you were on (with the keyboard), to put the keyboard back on it.
		const onRow = ae && this.bodyEl.contains(ae) ? ae.closest<HTMLElement>("[data-sw-id]")?.dataset.swId : undefined;
		// A button or link in the open row (Right, Open note): back on the one with the same words.
		const onControl = onRow && ae && !ae.hasClass("sw-thing-head") && ae.matches("button, a[href]") ? ae.textContent : null;
		// A button at the top you were on: the keyboard goes back to it, or to the one in its place.
		const topButtons = () => [...this.headEl.querySelectorAll<HTMLElement>(".nav-action-button")];
		const onButton = ae && this.headEl.contains(ae) ? ae.getAttribute("aria-label")?.split(":")[0] : undefined;
		const buttonAt = ae ? topButtons().indexOf(ae) : -1;
		const wasHere = !!ae && ae !== this.contentEl && this.contentEl.contains(ae);
		this.headEl.empty();
		this.bodyEl.empty();
		this.drawRest();
		this.bodyEl.scrollTop = top;
		if (onRow) {
			const row = this.bodyEl.querySelector<HTMLElement>(`[data-sw-id="${CSS.escape(onRow)}"]`);
			const same = onControl ? [...(row?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])].find((c) => c.textContent === onControl) : undefined;
			// A card (Guided) has no head: its first button.
			(same ?? row?.querySelector<HTMLElement>(":scope > .sw-thing-head") ?? row?.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
		}
		if (onButton) {
			const all = topButtons();
			(all.find((b) => b.getAttribute("aria-label")?.split(":")[0] === onButton) ?? all[Math.min(buttonAt, all.length - 1)])?.focus({ preventScroll: true });
		}
		// The row or button is gone (graded and hidden, the list made again): the first row, not the page.
		if (wasHere && !this.contentEl.contains(activeDocument.activeElement)) this.firstStop()?.focus({ preventScroll: true });
	}

	/** The keyboard into this pane, on its first row. */
	focusList() {
		this.firstStop()?.focus({ preventScroll: true });
	}

	/** Where the keyboard goes in this pane: the first row, else the first button. */
	private firstStop(): HTMLElement | null {
		return this.bodyEl.querySelector<HTMLElement>(".sw-thing-head, .sw-item button, button") ?? this.headEl.querySelector<HTMLElement>(".nav-action-button");
	}

	private drawRest() {
		if (this.saved) return this.drawSaved(this.saved);
		if (!this.items.length) return this.drawIdle();
		const left = this.items.filter((i) => !i.grade).length;
		const top = this.drawTop(false);
		if (this.simple) this.drawListMenu(top);
		this.drawFilm();
		if (this.simple) {
			const list = this.bodyEl.createDiv({ cls: "sw-list" });
			const shown = this.shownItems();
			this.held = shown.map((i) => i.topic.id);
			for (const it of shown) this.drawThing(list, it);
			if (!shown.length && left) {
				// Say what hides them, and one click to see them again.
				const st = this.plugin.settings;
				const only = st.dueOnly && !st.listKind && !st.listTag;
				const empty = list.createDiv({ cls: "pane-empty sw-idle" });
				empty.createDiv({ text: `${only ? "Nothing is due now." : "Nothing here with this filter."} ${plural(this.items.length, "topic")} hidden.` });
				const b = empty.createEl("button", { text: "Show all", attr: { type: "button" } });
				b.addEventListener("click", () => this.clearFilters());
			}
		} else {
			this.bodyEl.createDiv({ cls: "sw-muted", text: left ? `${this.items.length - left} of ${this.items.length} done` : "Done" });
			this.items.forEach((it, n) => this.drawItem(it, n));
		}
		if (!left) this.drawDone();
	}

	/** The film to write about: its poster, one question, and a button that puts its heading in your note. */
	private drawFilm() {
		const now = this.plugin.filmNow();
		if (!now) return;
		const { film, file } = now;
		const el = this.bodyEl.createDiv({ cls: "sw-film" });
		const poster = this.plugin.filmPoster(file);
		if (poster) el.createEl("img", { cls: "sw-film-poster", attr: { src: poster, alt: "" } });
		const main = el.createDiv({ cls: "sw-film-main" });
		const head = main.createDiv({ cls: "sw-film-head" });
		head.createEl("a", { cls: "internal-link sw-film-title", text: film.title, href: file.path, attr: { "data-href": file.path } });
		wireLinks(this.app, head, file.path, this);
		if (film.quote) {
			const q = main.createEl("blockquote", { cls: "sw-film-quote", text: `“${film.quote}”` });
			if (film.from) q.createDiv({ cls: "sw-film-from", text: film.from });
		}
		main.createDiv({ cls: "sw-film-ask", text: film.ask });
		const words = this.items.filter((i) => i.topic.obsi?.kind === "word" && !i.topic.obsi.full).length;
		if (words > 1) main.createDiv({ cls: "sw-film-hint", text: `Use ${Math.min(words, 3)} words from this list.` });
		const foot = main.createDiv({ cls: "sw-film-foot" });
		const go = foot.createEl("button", { cls: "sw-film-go", text: film.note ? "Go to it" : "Write about it", attr: { type: "button" } });
		if (film.note) setTooltip(go, `In ${film.note.replace(/\.md$/, "")}`);
		go.addEventListener("click", () => void this.writeFilm());
		const icon = (name: string, label: string, click: () => void) => {
			const b = foot.createEl("button", { cls: "clickable-icon", attr: { type: "button", "aria-label": label } });
			setIcon(b, name);
			b.addEventListener("click", click);
		};
		icon("message-circle-question", "Another question", () => void this.plugin.nextAsk());
		icon("shuffle", "Another film", () => void this.plugin.nextFilm(true));
		icon("search", "Choose a film", () => this.plugin.chooseFilm());
	}

	/** Puts the film's heading in your note. When it is there already, goes to it. */
	async writeFilm() {
		const now = this.plugin.filmNow();
		if (!now) return;
		try {
			if (now.film.note && (await openFilmHeading(this.app, now.film.note, now.file))) return;
			const note = await insertFilmHeading(this.app, this.plugin.settings, now.file, now.film.title, quoteBlock(now.film));
			this.plugin.wroteFilm(note.path);
			this.draw();
		} catch (e) {
			new Notice("Could not put the film in a note: " + (e instanceof Error ? e.message : String(e)));
		}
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
		btn("file-plus", "New topic note", () => this.plugin.openNewTopic());
		btn("book-a", "My words", () => new WordsModal(this.plugin).open());
		return bar;
	}

	/**
	 * The question AI checks your answer against. Simple shows no question, so you write freely under
	 * the heading: for a note, that is "explain it". Guided: the question put in your note.
	 */
	private question(it: Item): string {
		return this.simple && it.topic.file ? `Explain ${it.topic.title} in your own words.` : it.prompt.text;
	}

	private get simple(): boolean {
		return this.plugin.settings.style === "simple";
	}

	/** Simple: one line a thing. Click it to see what it really says, then say right or wrong. */
	private drawThing(list: HTMLElement, it: Item) {
		// A row of Obsidian's own tree, like a file in Search: an arrow, the name, a flair on the right.
		const row = list.createDiv({ cls: "sw-thing tree-item" });
		row.dataset.swId = it.topic.id;
		// Insert topic heading uses the one the mouse is on.
		row.addEventListener("mouseenter", () => (this.plugin.hoverTopic = it.topic));
		row.addEventListener("mouseleave", () => {
			if (this.plugin.hoverTopic === it.topic) this.plugin.hoverTopic = null;
		});
		const shownOpen = it.open || (!!it.peek && !!it.usage);
		row.toggleClass("is-open", it.open);
		row.toggleClass("is-graded", !!it.grade);
		row.toggleClass("is-collapsed", !shownOpen);
		const head = row.createDiv({ cls: "sw-thing-head tree-item-self is-clickable mod-collapsible" });
		head.toggleClass("is-active", it.open);
		const img = this.cueImage(it.topic);
		// The arrow, like a file in Search: it opens to show what is under it.
		const arrow = head.createDiv({ cls: "tree-item-icon collapse-icon" });
		setIcon(arrow, "right-triangle");
		arrow.toggleClass("is-collapsed", !shownOpen);
		const cue = head.createDiv({ cls: "sw-thing-cue tree-item-inner" });
		// A picture note shows only its picture until you check it: the name would give it away.
		if (img && !it.open && !it.grade) cue.createEl("img", { attr: { src: img, alt: "A picture to write about" } });
		else {
			const text = it.topic.obsi ? it.topic.obsi.word : this.rowName(it.topic);
			// A card with a picture on the front shows the picture, and the words beside it.
			const pic = it.topic.obsi ? this.textPicture(text, it.topic.obsi.file) : null;
			if (pic) {
				cue.createEl("img", { attr: { src: pic.src, alt: pic.rest || "A picture" } });
				if (pic.rest) cue.createSpan({ text: " " + pic.rest });
			} else {
				const pics = this.pictureCount(it.topic);
				if (pics) {
					const mark = cue.createSpan({ cls: "sw-pic-mark" });
					setIcon(mark, "image");
					setTooltip(mark, pics === 1 ? "Has a picture" : `Has ${pics} pictures`, { placement: "top" });
				}
				if (it.topic.example) {
					const mark = cue.createSpan({ cls: "sw-example-mark" });
					setIcon(mark, "graduation-cap");
					setTooltip(mark, "Example note", { placement: "top" });
				}
				cue.appendText(text);
				// A name made short ("CS: Chambers"): point at it to read all of it.
				if (!it.topic.obsi && text !== it.topic.title) setTooltip(cue, it.topic.title, { placement: "top" });
			}
		}
		// Not due yet (only in "Everything"): when it is due, instead of its kind.
		const card = this.plugin.data.cards[it.topic.id];
		const later = !it.grade && !!card && !isNew(card) && card.due > dayEnd(Date.now());
		row.toggleClass("is-later", later);
		// Check my words: what AI said is the label, in its color. "Almost · 2d" when it is graded too.
		const u = it.usage?.found ? it.usage : null;
		const verdict = u ? (u.right ? "right" : u.almost ? "almost" : "wrong") : "";
		// Fuzzy in an Obsi app's quick look on the phone, since you last wrote about it here.
		const fuzzy = !u && !it.grade ? this.plugin.fuzzyAt(it.topic.id) : 0;
		const label = u
			? { right: "Right", almost: "Almost", wrong: "Wrong" }[verdict as "right"] + (it.grade ? ` · ${shortDays(it.days)}` : "")
			: it.grade
				? `${gradeName(it.grade)} · ${shortDays(it.days)}`
				: fuzzy
					? "Fuzzy on phone"
					: later
						? `in ${shortDays((card.due - Date.now()) / DAY)}`
						: isMissed(card)
							? "Missed"
							: kindLabel(it.topic, !!img);
		const flair = head.createDiv({ cls: "tree-item-flair-outer" }).createSpan({ cls: "sw-thing-kind tree-item-flair", text: label });
		if (verdict) flair.addClass(`sw-verdict-${verdict}`);
		else if (fuzzy) {
			flair.addClass("sw-verdict-almost");
			setTooltip(flair, `You tapped Fuzzy on the phone ${agoLabel(fuzzy)}. It comes first until you write about it.`, { placement: "left" });
		} else if (!it.grade && !later && isMissed(card)) {
			flair.addClass("sw-verdict-wrong");
			setTooltip(flair, "You missed this last time. It comes first until you get it right.", { placement: "left" });
		} else setTooltip(flair, this.rowInfo(it, !!img && !it.open && !it.grade), { placement: "left" });
		// Answered ones can be done again at once: the time shown is only when it is best to.
		head.setAttrs({ role: "button", tabindex: "0", "aria-expanded": String(shownOpen) });
		// For Sidebar Jump: it starts on the topic you write about now. A picture row has no words for f to find.
		if (it.topic.id === this.current) head.setAttr("data-sidebar-jump-current", "");
		if (!cue.textContent?.trim()) head.setAttr("data-sidebar-jump-label", "Picture");
		const toggle = () => this.toggleThing(it);
		head.addEventListener("click", toggle);
		// The keys of the file list: up and down move, right opens (or goes into it), left closes.
		head.addEventListener("keydown", (e) => {
			if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
			if (e.key === "Enter" || e.key === " ") toggle();
			else if (e.key === "ArrowDown" || e.key === "ArrowUp") this.stepRow(head, e.key === "ArrowDown" ? 1 : -1);
			else if (e.key === "Home" || e.key === "End") this.stepRow(head, e.key === "Home" ? -Infinity : Infinity);
			else if (e.key === "ArrowRight" && !shownOpen) toggle();
			else if (e.key === "ArrowRight") row.querySelector<HTMLElement>(".sw-box button, .sw-box a[href]")?.focus();
			else if (e.key === "ArrowLeft" && shownOpen) toggle();
			else return;
			e.preventDefault();
		});
		// Right-click (or long-press on a phone, or the menu key): what you can do with this row.
		head.addEventListener("contextmenu", (e) => {
			e.preventDefault();
			// The Menu key on Windows sends a second one when it comes up, after Sidebar Jump opened the menu
			// on the way down: one menu, not two (a second one left open makes keys do nothing).
			if (this.menuUp && Date.now() - this.menuAt < 600) return;
			this.menuAt = Date.now();
			this.thingMenu(it, e, head);
		});
		if (!shownOpen) return;
		// One quiet box under the row, like the matches under a file in Search: a part for each thing.
		const box = row.createDiv({ cls: "sw-box" });
		// Left in the box: back to the row. (Escape closes the row: see onEscape.)
		box.addEventListener("keydown", (e) => {
			if (e.key !== "ArrowLeft" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
			const tag = (e.target as HTMLElement).tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") return;
			e.preventDefault();
			head.focus();
		});
		this.drawUsage(box, it);
		if (!it.open) {
			// Graded by Check my words: its grade, and a button to change it, under what AI said.
			if (it.grade && it.undo && !this.saved?.items.includes(it)) this.drawGrades(box, it);
			return;
		}
		this.drawNote(box, it);
		if (it.answer.trim() && (this.plugin.ai.usable() || it.ai)) this.drawAi(box.createDiv({ cls: "sw-ai" }), it);
		// A saved check is to read again: nothing is graded twice.
		if (!this.saved?.items.includes(it)) this.drawGrades(box, it);
	}

	/** A click on a row: open it to check it, or close it. */
	private toggleThing(it: Item) {
		if (it.open || it.peek) {
			it.open = false;
			it.peek = false;
			it.aiBefore = undefined;
			this.draw();
			return;
		}
		// Answered already, with an AI result: show the result, and keep the answer.
		if ((it.grade || this.saved?.items.includes(it) || it.usage?.found) && it.usage) {
			it.peek = true;
			this.draw();
			return;
		}
		// Graded: open it to read again. The grade stays, and "Change to" can change it.
		if (it.grade) {
			for (const o of this.items) o.open = false;
			it.open = true;
			this.draw();
			return;
		}
		void this.check(it);
	}

	/** Moves the keyboard to another row: by one, or to the first or last (by -Infinity or Infinity). */
	private stepRow(from: HTMLElement, by: number) {
		// The rows, then a button after them (Write more, Show all), so Down reaches it too.
		const heads = [...this.bodyEl.querySelectorAll<HTMLElement>(".sw-thing > .sw-thing-head, .sw-idle button")];
		const at = heads.indexOf(from);
		const to = heads[Math.max(0, Math.min(heads.length - 1, Number.isFinite(by) ? at + by : by < 0 ? 0 : heads.length - 1))];
		if (!to || to === from) return;
		to.focus({ preventScroll: true });
		to.scrollIntoView({ block: "nearest" });
	}

	/** The row's menu, as Obsidian's own rows have: open or close, grade, the note, and for words Delete. */
	private thingMenu(it: Item, e: MouseEvent, head: HTMLElement) {
		const m = new Menu();
		const open = it.open || (!!it.peek && !!it.usage);
		// Sections show in the order they are first used.
		m.addItem((i) =>
			i
				.setSection("toggle")
				.setTitle(open ? "Close" : it.grade ? "Show it again" : "Check it")
				.setIcon(open ? "chevrons-down-up" : "chevrons-up-down")
				.onClick(() => this.toggleThing(it)),
		);
		const saved = !!this.saved?.items.includes(it);
		if (it.open && !it.grade && !saved) {
			m.addItem((i) => i.setSection("grade").setTitle("Right").setIcon("check").onClick(() => this.grade(it, RIGHT)));
			m.addItem((i) => i.setSection("grade").setTitle("Wrong").setIcon("x").onClick(() => this.grade(it, WRONG)));
		} else if (it.grade && (it.undo || it.aiBefore) && !saved && (it.open || it.peek)) {
			const other = it.grade === RIGHT ? WRONG : RIGHT;
			m.addItem((i) => i.setSection("grade").setTitle(`Change to ${gradeName(other)}`).setIcon(other === RIGHT ? "check" : "x").onClick(() => this.grade(it, other)));
		}
		const file = it.topic.file;
		const hl = it.topic.obsi;
		if (hl?.kind === "highlight" && this.plugin.highlightNote(hl)) {
			m.addItem((i) => i.setSection("open").setTitle("Open where it was highlighted").setIcon("quote").onClick(() => void this.plugin.openHighlight(hl)));
		}
		if (file) {
			m.addItem((i) =>
				i
					.setSection("open")
					.setTitle("Open note in new tab")
					.setIcon("file-plus")
					.onClick(() => void this.app.workspace.getLeaf("tab").openFile(file)),
			);
		}
		m.addItem((i) =>
			i
				.setSection("open")
				.setTitle(it.topic.obsi?.kind === "quote" || it.topic.obsi?.kind === "highlight" ? "Cite it in your note" : "Insert a heading for it")
				.setIcon(it.topic.obsi?.kind === "quote" || it.topic.obsi?.kind === "highlight" ? "quote" : "heading")
				.onClick(() => {
					// It puts the heading for the topic the mouse is on: this one, for this one click.
					const was = this.plugin.hoverTopic;
					this.plugin.hoverTopic = it.topic;
					this.plugin.insertTopicHeading();
					this.plugin.hoverTopic = was;
				}),
		);
		const o = it.topic.obsi;
		if (o && this.plugin.canDelete(o)) {
			// "I know it": it stops coming up. In My words, you can learn it again.
			const known = this.plugin.isKnown(o);
			m.addItem((i) =>
				i
					.setSection("danger")
					.setTitle(known ? "Learn it again" : "I know it")
					.setIcon(known ? "rotate-ccw" : "check-check")
					.onClick(() => void this.plugin.setKnown(o, !known).then(() => new Notice(known ? `"${itemTitle(o)}" comes up again.` : `"${itemTitle(o)}" will not come up now. Find it in My words.`))),
			);
			m.addItem((i) =>
				i
					.setSection("danger")
					.setTitle("Delete")
					.setIcon("trash-2")
					.setWarning(true)
					.onClick(() => void this.plugin.deleteItem(o)),
			);
		}
		// From the menu key there is no mouse place: the menu goes under the row.
		if (e.clientX || e.clientY) m.showAtMouseEvent(e);
		else {
			const r = head.getBoundingClientRect();
			m.showAtPosition({ x: r.left + 24, y: r.bottom }, head.doc);
		}
		this.menuUp = true;
		// Which key closed it: Escape gives the row its keyboard back; a pick (Enter) goes where the pick goes.
		let lastKey = "";
		const seeKey = (k: KeyboardEvent) => (lastKey = k.key);
		head.win.addEventListener("keydown", seeKey, true);
		// Where the pick put the keyboard (Insert a heading: the note). Sidebar Jump moves it to the pane a moment
		// after a menu closes; it goes back there. Watched from now: a pick runs before the menu hides.
		let went: HTMLElement | null = null;
		const seeFocus = (f: FocusEvent) => {
			const t = f.target as HTMLElement | null;
			if (t && t !== this.containerEl && t !== head.doc.body && t !== head && !t.closest(".menu")) went = t;
		};
		head.doc.addEventListener("focusin", seeFocus, true);
		menuVimKeys(m, head.doc, () => {
			head.win.removeEventListener("keydown", seeKey, true);
			this.menuUp = false;
			this.menuHidAt = Date.now();
			window.setTimeout(() => {
				head.doc.removeEventListener("focusin", seeFocus, true);
				const now = head.doc.activeElement;
				// Sidebar Jump puts the keyboard back on the row (or the pane) a moment after a menu closes, even
				// when the pick went to the note: the pick wins.
				const pulledBack = lastKey !== "Escape" && !!went && went.isConnected && now === head;
				if (now && now !== head.doc.body && now !== this.containerEl && !pulledBack) return;
				const back = lastKey === "Escape" ? head : (went ?? head);
				// Closed with Escape: the keyboard goes back to the row, not to the pane or the page.
				if (back.isConnected) back.focus({ preventScroll: true });
			}, 150);
		});
	}

	/**
	 * A row's tooltip: where it is from, and when it comes back. "Word from Dune. Due in 3 days (Tue, 29 Dec)."
	 * `hide`: a picture not checked yet, so its note's name would give it away.
	 */
	private rowInfo(it: Item, hide: boolean): string {
		const from = hide ? "Picture" : topicSource(it.topic);
		const when = it.grade ? `Comes back ${it.days < 1 ? "today" : `in ${daysLabel(it.days)} (${dayName(Date.now() + it.days * DAY)})`}` : dueText(this.plugin.data.cards[it.topic.id], dayEnd(Date.now()));
		return `${from}. ${when}.`;
	}

	/** "Idea", "Picture", "Word", "Card" or "Quote". */
	private kindOf(it: Item): string {
		return kindLabel(it.topic, !!this.cueImage(it.topic));
	}

	/** Answered before and not due until after today. Shown with "in 3d". */
	private isLater(it: Item): boolean {
		const card = this.plugin.data.cards[it.topic.id];
		return !it.grade && !!card && !isNew(card) && card.due > dayEnd(Date.now());
	}

	/** The list as the menu says: one kind or all, sorted, maybe without the ones answered. */
	private shownItems(): Item[] {
		const s = this.plugin.settings;
		const kinds = new Set(this.items.map((i) => this.kindOf(i)));
		const kind = kinds.has(s.listKind) ? s.listKind : "";
		// The tag filter is worked out once, not once a row: it counts the tags of every topic note.
		const tagFilter = this.plugin.tagFilter();
		const list = this.items.filter((i) => (!kind || this.kindOf(i) === kind) && this.plugin.passesTag(i.topic, tagFilter) && !(s.hideDone && i.grade) && !(s.dueOnly && this.isLater(i)));
		const card = (i: Item) => this.plugin.data.cards[i.topic.id];
		const name = (i: Item) => (i.topic.obsi ? i.topic.obsi.word : i.topic.title).toLowerCase();
		const later = new Set(list.filter((i) => this.isLater(i)));
		const sec = (i: Item) => (s.listFollow ? this.sectionIds.indexOf(i.topic.id) : -1);
		// A miss is the next one up: one you just got Wrong does not go down with the done ones, and one you
		// missed before (here or in an app) comes before the others that are due.
		const missed = (i: Item) => (i.grade ? i.grade === WRONG : isMissed(card(i)));
		const place = (i: Item) => (s.listFollow && i.topic.id === this.current ? 0 : sec(i) >= 0 ? 1 : missed(i) ? 1.5 : s.doneLast && (i.usedAt || i.grade) ? 4 : later.has(i) ? 3 : 2);
		const by: Record<ListSort, (a: Item, b: Item) => number> = {
			// The list comes due first, so its own order is the due order.
			// The ones you used go to the top, newest first. The rest stay in due order.
			// The one you work on now is on top. The ones you are done with go to the bottom, the last one done last.
			due: (a, b) => {
				// The topic you work on, then the words of the section under your cursor (in your order), then the
				// rest, then the ones you are done with.
				// Rows join the list over time (a check, Add a word), so its own order is not always the due order:
				// a row not due until a later day ("in 4d") always goes after the ones due now, soonest first.
				return place(a) - place(b) || (place(a) === 1 ? sec(a) - sec(b) : place(a) === 3 ? (card(a)?.due ?? 0) - (card(b)?.due ?? 0) : place(a) === 4 ? (a.usedAt ?? 0) - (b.usedAt ?? 0) : 0);
			},
			name: (a, b) => name(a).localeCompare(name(b)),
			kind: (a, b) => this.kindOf(a).localeCompare(this.kindOf(b)),
			answered: (a, b) => (card(b)?.lastAt ?? 0) - (card(a)?.lastAt ?? 0),
		};
		let out = list.slice().sort(by[s.listSort] ?? by.due);
		// Next word on top: the first one you have not written goes above the words of this section, so the top
		// row changes to a new one each time you write the one on top.
		if (s.listSort === "due" && s.listFollow && s.listTop === "next") {
			const next = out.findIndex((i) => (place(i) === 1.5 || place(i) === 2) && !i.usedAt && !i.grade);
			const at = out.findIndex((i) => place(i) > 0);
			if (next > at && at >= 0) out.splice(at, 0, ...out.splice(next, 1));
		}
		if (s.listDesc) out.reverse();
		// The rows keep their order until something should move them (see held). New rows go last.
		if (this.held) {
			const pos = new Map(this.held.map((id, n) => [id, n]));
			out = out.sort((a, b) => (pos.get(a.topic.id) ?? 1e9) - (pos.get(b.topic.id) ?? 1e9));
		}
		return out;
	}

	/** One small button at the top. It opens a menu: which kind, the sort, its direction, and hide answered. */
	private drawListMenu(top: HTMLElement) {
		const s = this.plugin.settings;
		// Every kind you have, not only the ones in this list: picking one builds a list of only that kind.
		const counts = this.plugin.kindCounts();
		const kinds = KIND_ORDER.filter((k) => counts.has(k));
		const kind = kinds.includes(s.listKind) ? s.listKind : "";
		const { tag, without } = this.plugin.tagFilter();
		const busy = !!kind || !!tag || s.listSort !== "due" || s.listDesc || s.hideDone || s.dueOnly;
		const tagLabel = tag ? `${without ? "Without" : "Only"} #${tag}` : "Any tag";
		const b = top.createDiv({ cls: "clickable-icon nav-action-button", attr: { role: "button", tabindex: "0", "aria-label": `Filter and sort: ${kind ? kind + "s" : "all"}${tag ? ", " + tagLabel : ""}` } });
		b.toggleClass("is-active", busy);
		setIcon(b, "list-filter");
		// A pick deep inside closes only its own little menu: close them all.
		let menu: Menu | null = null;
		const set = (change: () => void) => {
			menu?.hide();
			this.held = null;
			change();
			this.plugin.saveSoon();
			this.draw();
		};
		// A menu inside a menu: Obsidian has it, but it is not in its typings.
		const sub = (m: Menu, title: string, icon: string): Menu => {
			let out: Menu | null = null;
			m.addItem((i) => {
				i.setTitle(title).setIcon(icon);
				out = (i as unknown as { setSubmenu: () => Menu }).setSubmenu();
			});
			if (out) enterOpensSub(out);
			return out ?? m;
		};
		// Enter or Space opens the menu too, like the other buttons. While the menu is open, the keys are the
		// menu's: Enter picks or opens the row you are on, and must not open the menu again.
		let shown = false;
		b.addEventListener("keydown", (e) => {
			if ((e.key !== "Enter" && e.key !== " ") || shown) return;
			e.preventDefault();
			b.click();
		});
		b.addEventListener("click", (e) => {
			const m = new Menu();
			menu = m;
			shown = true;
			// Counted again now: words from the apps can load after the side bar was drawn.
			const counts = this.plugin.kindCounts();
			const kinds = KIND_ORDER.filter((k) => counts.has(k));
			const kind = kinds.includes(s.listKind) ? s.listKind : "";
			const tags = this.plugin.tagCounts();
			const { tag, without } = this.plugin.tagFilter();
			const tagLabel = tag ? `${without ? "Without" : "Only"} #${tag}` : "Any tag";
			const total = [...counts.values()].reduce((a, b) => a + b, 0);
			const sortNames: Record<ListSort, string> = { due: "Due first", name: "Name", kind: "Kind", answered: "Last answered" };

			// Show: which kind of topic.
			const pickKind = (k: string) => {
				m.hide();
				if (s.listKind === k) return;
				s.listKind = k;
				this.plugin.saveSoon();
				void this.plugin.rebuildList();
			};
			const show = sub(m, `Show: ${kind ? kind + "s" : "All"}`, "shapes");
			show.addItem((i) => i.setTitle(`All (${total})`).setChecked(!kind).onClick(() => pickKind("")));
			for (const k of kinds) show.addItem((i) => i.setTitle(`${k}s (${counts.get(k)})`).setChecked(kind === k).onClick(() => pickKind(k)));

			// Tag: only notes with a tag, or every topic without it (to filter out #ai-made).
			if (tags.size) {
				const pickTag = (t: string) => {
					m.hide();
					if (s.listTag === t) return;
					s.listTag = t;
					this.plugin.saveSoon();
					void this.plugin.rebuildList();
				};
				const tm = sub(m, `Tag: ${tagLabel}`, "tags");
				tm.addItem((i) => i.setTitle("Any tag").setChecked(!tag).onClick(() => pickTag("")));
				for (const [t, n] of tags) {
					const one = sub(tm, `#${t} (${n})`, "hash");
					one.addItem((i) => i.setTitle(`Only #${t}`).setChecked(tag === t && !without).onClick(() => pickTag(t)));
					one.addItem((i) => i.setTitle(`Without #${t}`).setChecked(tag === t && without).onClick(() => pickTag("-" + t)));
				}
			}

			// Sort: the order, then which way.
			const sm = sub(m, `Sort: ${sortNames[s.listSort] ?? "Due first"}${s.listDesc ? ", reversed" : ""}`, "arrow-up-down");
			for (const k of Object.keys(sortNames) as ListSort[])
				sm.addItem((i) =>
					i
						.setSection("sort")
						.setTitle(sortNames[k])
						.setChecked(s.listSort === k)
						.onClick(() => set(() => (s.listSort = k))),
				);
			const az = s.listSort === "name" || s.listSort === "kind";
			sm.addItem((i) => i.setSection("order").setTitle(az ? "A to Z" : "Normal order").setChecked(!s.listDesc).onClick(() => set(() => (s.listDesc = false))));
			sm.addItem((i) => i.setSection("order").setTitle(az ? "Z to A" : "Reversed").setChecked(s.listDesc).onClick(() => set(() => (s.listDesc = true))));
			if (s.listSort === "due") {
				sm.addItem((i) => i.setSection("move").setTitle("Topic under the cursor on top").setChecked(s.listFollow).onClick(() => set(() => (s.listFollow = !s.listFollow))));
				sm.addItem((i) =>
					i
						.setSection("move")
						.setTitle("Next word on top")
						.setChecked(s.listTop === "next")
						.setDisabled(!s.listFollow)
						.onClick(() => set(() => (s.listTop = s.listTop === "next" ? "section" : "next"))),
				);
				sm.addItem((i) => i.setSection("move").setTitle("Done ones at the bottom").setChecked(s.doneLast).onClick(() => set(() => (s.doneLast = !s.doneLast))));
			}

			// Two quick switches, on the top level.
			m.addSeparator();
			m.addItem((i) => i.setTitle("Only due").setIcon("clock").setChecked(s.dueOnly).onClick(() => set(() => (s.dueOnly = !s.dueOnly))));
			m.addItem((i) => i.setTitle("Hide answered").setIcon("check-check").setChecked(s.hideDone).onClick(() => set(() => (s.hideDone = !s.hideDone))));
			if (busy) m.addItem((i) => i.setTitle("Clear filters").setIcon("x").onClick(() => {
				m.hide();
				this.clearFilters();
			}));
			// Under the button, also when Enter opened it (then there is no mouse place).
			const r = b.getBoundingClientRect();
			m.showAtPosition({ x: r.left, y: r.bottom + 4, overlap: true, left: false }, b.doc);
			menuVimKeys(m, b.doc, () => {
				shown = false;
				this.menuHidAt = Date.now();
				// Back on this button (or the one drawn in its place after a pick), not on the page.
				window.setTimeout(() => {
					const now = b.doc.activeElement;
					if (now && now !== b.doc.body && now !== this.containerEl && now.isConnected) return;
					const again = b.isConnected ? b : this.headEl.querySelector<HTMLElement>(".nav-action-button[aria-label^='Filter and sort']");
					again?.focus({ preventScroll: true });
				}, 50);
			});
			void e;
		});
	}

	/** Back to the whole list, due first: no kind, tag, Only due or Hide answered. */
	private clearFilters() {
		const s = this.plugin.settings;
		const again = !!s.listKind || !!s.listTag;
		s.listKind = "";
		s.listTag = "";
		s.listSort = "due";
		s.listDesc = false;
		s.dueOnly = false;
		s.hideDone = false;
		this.held = null;
		this.plugin.saveSoon();
		if (again) void this.plugin.rebuildList();
		else this.draw();
	}

	/** A part's name in the list, as Settings says: "CS: Chambers", "Chambers", or in full. */
	private rowName(t: Topic): string {
		const style = this.plugin.settings.noteName;
		if (!t.part || style === "full" || !t.title.endsWith(": " + t.part)) return t.title;
		if (style === "none") return t.part;
		const fm = t.file ? this.app.metadataCache.getFileCache(t.file)?.frontmatter : undefined;
		const emoji = typeof fm?.emoji === "string" && fm.emoji.trim() ? fm.emoji.trim() : "";
		return emoji ? `${emoji} ${t.part}` : `${shortName(t.title.slice(0, -(t.part.length + 2)))}: ${t.part}`;
	}

	/** How many pictures a topic has: in its part, or in the whole note. */
	private pictureCount(t: Topic): number {
		if (!t.file) return 0;
		const cache = this.app.metadataCache.getFileCache(t.file);
		let from = 0;
		let to = Infinity;
		if (t.part) {
			const heads = cache?.headings ?? [];
			const i = heads.findIndex((h) => h.heading === t.part);
			if (i < 0) return 0;
			from = heads[i].position.start.offset;
			const next = heads.slice(i + 1).find((h) => h.level <= heads[i].level);
			if (next) to = next.position.start.offset;
		}
		return (cache?.embeds ?? []).filter((e) => {
			if (e.position.start.offset < from || e.position.start.offset >= to) return false;
			const dest = this.app.metadataCache.getFirstLinkpathDest(e.link, t.file!.path);
			// A picture, or an Excalidraw drawing ("Heart.excalidraw.md").
			return !!dest && (/^(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(dest.extension) || /\.excalidraw\.md$/i.test(dest.path));
		}).length;
	}

	/** The picture a topic note starts with. Null when it starts with words, or is not a note. */
	private cueImage(t: Topic): string | null {
		return t.file && !t.part ? cueImage(this.app, t.file) : null;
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

	/**
	 * Simple: what you wrote about a thing, for AI, from the note you last wrote in. The part under its
	 * heading ("Heart: Valves", or only "Valves"). With no such heading: the whole note when it has no
	 * headings, else the paragraph at the cursor.
	 */
	private writingAbout(it: Item): string {
		const view = this.lastNote(it.topic.file);
		if (!view) return "";
		const text = view.editor.getValue();
		for (const name of [this.headingName(it), it.topic.part ?? ""]) {
			const part = name ? sectionUnder(text, name) : "";
			if (part) return part;
		}
		// A word or card: only its own heading counts. Else every word you review would get a paragraph about something else.
		if (it.topic.obsi) return "";
		if (!/^#{1,6}\s/m.test(noteBody(text))) return noteBody(text).trim();
		return paragraphAt(view.editor);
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
			// Topics are waiting: the list comes up by itself. Once, so an empty pick cannot loop.
			if (!this.autoTried) {
				this.autoTried = true;
				window.setTimeout(() => void this.plugin.startSession(false, true), 0);
			}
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
			if (next) el.createDiv({ text: `Next topic: ${next}.` });
		}
	}

	private drawItem(it: Item, n: number) {
		// One stop for Sidebar Jump: h and l step across its buttons. Found by its question.
		const card = this.bodyEl.createDiv({ cls: "sw-item", attr: { "data-sidebar-jump-row": "", "data-sidebar-jump-label": it.prompt.text } });
		card.dataset.swId = it.topic.id;
		if (it.topic.id === this.current) card.setAttr("data-sidebar-jump-current", "");
		// Insert topic heading (Alt+I) uses the one the mouse is on.
		card.addEventListener("mouseenter", () => (this.plugin.hoverTopic = it.topic));
		card.addEventListener("mouseleave", () => {
			if (this.plugin.hoverTopic === it.topic) this.plugin.hoverTopic = null;
		});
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
			const path = it.topic.file?.path ?? it.topic.obsi?.file ?? this.plugin.cardsPath();
			const o = it.topic.obsi;
			if (it.topic.file || !o) {
				void this.renderNote(it.topic.file ? noteBody(it.noteText) || "_(This note is empty.)_" : it.noteText, body, path);
				return;
			}
			// A word with a word note shows the note's meaning and close words, and a link to it.
			void this.plugin.wordCard(o).then((n) => this.renderNote(answerText(o, this.plugin.wordInfo(o), n?.card, n?.link), body, path));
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
		// A highlight from an Obsi app: its note in the vault, at the highlight.
		const ho = it.topic.obsi;
		if (!file && ho?.kind === "highlight" && this.plugin.highlightNote(ho)) {
			const open = head.createEl("a", { cls: "sw-open", text: "Open note", href: "#" });
			open.addEventListener("click", (e) => {
				e.preventDefault();
				void this.plugin.openHighlight(ho);
			});
		}
		// An Obsi item is short, so it always shows. A note shows when Settings says.
		if (file && !this.plugin.settings.showNote) return;
		const body = box.createDiv({ cls: "sw-note-body markdown-rendered" });
		const o = it.topic.obsi;
		if (!file && o) {
			// The word or front first (the head only says the kind), then the same as in the simple list.
			const front = o.full ? "" : o.kind === "quote" || o.kind === "highlight" ? `> ${o.word}\n\n` : `**${o.word}**\n\n`;
			void this.plugin.wordCard(o).then((n) => this.renderNote(front + answerText(o, this.plugin.wordInfo(o), n?.card, n?.link), body, o.file ?? this.plugin.cardsPath()));
			return;
		}
		void this.renderNote(noteBody(it.noteText) || "_(This note is empty.)_", body, file?.path ?? "");
	}

	/** The note's text, with its pictures in it. Click a picture to see it big in a new tab. */
	private async renderNote(text: string, body: HTMLElement, path: string) {
		await MarkdownRenderer.render(this.app, text, body, path, this);
		wireLinks(this.app, body, path, this);
		body.querySelectorAll<HTMLElement>(".internal-embed.image-embed").forEach((embed) => {
			const link = embed.getAttribute("src");
			const file = link ? this.app.metadataCache.getFirstLinkpathDest(link.split("|")[0], path) : null;
			if (!file) return;
			embed.addClass("sw-note-pic");
			embed.setAttr("aria-label", "Open the picture in a window");
			embed.addEventListener("click", (e) => {
				e.preventDefault();
				e.stopPropagation();
				// Obsidian's own pop-out window on a computer. A phone has no windows: a new tab.
				void (Platform.isDesktopApp ? this.app.workspace.openPopoutLeaf({ size: { width: 900, height: 700 } }) : this.app.workspace.getLeaf("tab")).openFile(file);
			});
		});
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
			// The topic's pictures go under AI's answer, beside what it said. They leave the note text above, so they show once.
			const pics = it.topic.file ? imageEmbeds(it.noteText, 6, true) : [];
			el.parentElement?.toggleClass("sw-pics-below", pics.length > 0);
			if (pics.length) void this.renderNote(pics.map((l) => `![[${l}]]`).join("\n\n"), el.createDiv({ cls: "sw-note-body sw-ai-pics markdown-rendered" }), it.topic.file!.path);
			return;
		}
		if (it.aiBusy) {
			el.createDiv({ cls: "sw-muted", text: "Checking…" });
			return;
		}
		const b = el.createEl("button", { cls: "sw-answer-btn", attr: { type: "button" } });
		setIcon(b.createSpan({ cls: "sw-answer-icon" }), "sparkles");
		b.createSpan({ text: "Check with AI" });
		b.addEventListener("click", () => void this.askAi(it));
		if (this.plugin.ai.lastError) el.createDiv({ cls: "sw-error", text: this.plugin.ai.lastError });
	}

	/** "Did you have it right?" with two buttons. The days until it comes back show on hover. */
	private drawGrades(wrap: HTMLElement, it: Item) {
		if (it.grade && !it.aiBefore) {
			// Graded already: say how. One button changes it, while it is in the list.
			const done = wrap.createDiv({ cls: "sw-answer" });
			done.createSpan({ cls: "sw-ai-picked", text: `Marked ${gradeName(it.grade)} · back in ${daysLabel(it.days)}` });
			if (it.undo) {
				const other = it.grade === RIGHT ? WRONG : RIGHT;
				const b = done.createEl("button", { cls: "sw-answer-btn", attr: { type: "button" } });
				setIcon(b.createSpan({ cls: "sw-answer-icon" }), other === RIGHT ? "check" : "x");
				b.createSpan({ text: `Change to ${gradeName(other)}` });
				b.addEventListener("click", () => this.grade(it, other));
			}
			return;
		}
		const days = preview(this.plugin.data.cards[it.topic.id], this.plugin.sharedId(it.topic), Date.now());
		const row = wrap.createDiv({ cls: "sw-answer", attr: { role: "group", "aria-label": "Did you have it right?" } });
		const btn = (g: Grade, icon: string) => {
			const b = row.createEl("button", { cls: "sw-answer-btn", attr: { type: "button" } });
			setIcon(b.createSpan({ cls: "sw-answer-icon" }), icon);
			b.createSpan({ text: gradeName(g) });
			setTooltip(b, `${gradeName(g)}, back in ${daysLabel(days[g])}`, { placement: "top" });
			// What AI suggests is the main button, as in Obsidian's own dialogs.
			if (it.ai && it.ai.grade >= RIGHT === (g === RIGHT)) b.addClass("mod-cta");
			if (g === RIGHT) b.addClass("sw-default");
			b.addEventListener("click", () => this.grade(it, g));
		};
		if (it.grade && it.aiBefore) {
			// AI picked: say so, and one button to change it.
			const other = it.grade === RIGHT ? WRONG : RIGHT;
			row.createSpan({ cls: "sw-ai-picked", text: `AI marked it ${gradeName(it.grade)} · back in ${daysLabel(it.days)}` });
			const b = row.createEl("button", { cls: "sw-answer-btn", attr: { type: "button" } });
			setIcon(b.createSpan({ cls: "sw-answer-icon" }), other === RIGHT ? "check" : "x");
			b.createSpan({ text: `Change to ${gradeName(other)}` });
			b.addEventListener("click", () => this.grade(it, other));
			const ok = row.createEl("button", { cls: "sw-answer-btn sw-default mod-cta", text: "OK", attr: { type: "button" } });
			ok.addEventListener("click", () => this.grade(it, it.grade!));
		} else {
			btn(RIGHT, "check");
			btn(WRONG, "x");
		}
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

	/**
	 * Check my words (Alt+K) on a paragraph: finds the topic in the list it is about, opens it with the
	 * paragraph as your answer, and asks AI. Gives AI's answer (null without AI). False when no topic in the list fits.
	 */
	async checkWriting(paragraph: string, heading: string): Promise<{ id: string; ai: AiCheck | null } | false> {
		// Graded ones too: you can make your writing better and check it again.
		const open = this.items.filter((i) => i.topic.file);
		const topics = await Promise.all(
			open.map(async (i) => {
				const raw = await this.app.vault.cachedRead(i.topic.file!);
				return { id: i.topic.id, title: i.topic.title, part: i.topic.part, example: !!i.topic.example, file: i.topic.file?.basename, text: i.topic.part ? sectionUnder(raw, i.topic.part) : raw };
			}),
		);
		const id = topicFor(paragraph, heading, topics);
		const it = open.find((i) => i.topic.id === id);
		if (!it) return false;
		this.markUsed(it);
		if (it.grade) {
			// Checked again after a grade: the new answer and AI's new check show. The grade stays, and can be changed.
			for (const o of this.items) o.open = false;
			it.answer = paragraph;
			it.ai = this.plugin.ai.kept(this.question(it), it.noteText, paragraph);
			it.open = true;
			it.peek = false;
			it.fromNote = true;
			this.draw();
			await this.app.workspace.revealLeaf(this.leaf);
			this.bodyEl.querySelector(".is-open")?.scrollIntoView({ block: "nearest" });
			if (!this.plugin.ai.usable()) return { id: it.topic.id, ai: it.ai };
			if (!it.ai) await this.askAi(it);
			return { id: it.topic.id, ai: it.ai };
		}
		await this.check(it, paragraph);
		it.fromNote = true;
		if (it.grade || !this.plugin.ai.usable()) return { id: it.topic.id, ai: it.ai };
		// check() may have asked AI already: the same question is asked once, and this waits for it.
		if (!it.ai) await this.askAi(it);
		return { id: it.topic.id, ai: it.ai ?? (await this.plugin.ai.checkAnswer(this.question(it), it.noteText, paragraph)) };
	}

	/** Reads what you wrote under the question (or takes [answer]), then shows what the topic really says. */
	private async check(it: Item, answer?: string) {
		if (it.grade) return;
		for (const o of this.items) o.open = false;
		it.fromNote = answer !== undefined;
		it.answer = answer !== undefined ? answer : this.simple ? this.writingAbout(it) : it.file ? answerRegion(await liveText(this.app, it.file), it.marker) : "";
		if (it.topic.obsi) await this.plugin.fillMeaning(it.topic.obsi);
		const raw = it.topic.file ? await this.app.vault.cachedRead(it.topic.file) : "";
		it.noteText = it.topic.file ? (it.topic.part ? sectionUnder(raw, it.topic.part) : raw) : it.topic.obsi ? itemText(it.topic.obsi) : "";
		it.ai = it.answer ? this.plugin.ai.kept(this.question(it), it.noteText, it.answer) : null;
		it.open = true;
		this.aiPick(it);
		this.draw();
		// Keys 1 (wrong) and 2 (right) work in the side bar. Focus moves here, so they do not type in the note.
		await this.app.workspace.revealLeaf(this.leaf);
		// Not on a phone: there are no keys, and a ring would stay on the button.
		if (!Platform.isMobile) this.bodyEl.querySelector<HTMLButtonElement>(".is-open .sw-default")?.focus({ preventScroll: true });
		this.bodyEl.querySelector(".is-open")?.scrollIntoView({ block: "nearest" });
		if (!it.ai && it.answer && this.plugin.settings.ai.auto && this.plugin.ai.usable()) void this.askAi(it);
	}

	private async askAi(it: Item) {
		if (it.aiBusy || !it.answer) return;
		it.aiBusy = true;
		this.draw();
		it.ai = await this.plugin.ai.checkAnswer(this.question(it), it.noteText, it.answer);
		it.aiBusy = false;
		this.aiPick(it);
		this.draw();
		// Not on a phone: there are no keys, and a ring would stay on the button.
		if (!Platform.isMobile) this.bodyEl.querySelector<HTMLButtonElement>(".is-open .sw-default")?.focus({ preventScroll: true });
	}

	/** The words and cards in the list that are not answered yet, for Check my words. */
	/** The words Check my words found used wrong or almost right: they go first in a new list. */
	missedIds(): string[] {
		return this.items.filter((i) => i.usage?.found && !i.usage.right).map((i) => i.topic.id);
	}

	/** The topics in the side bar, in the order they show. */
	listTopics(): Topic[] {
		return this.simple ? this.shownItems().map((i) => i.topic) : this.items.map((i) => i.topic);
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
			if (check.found) it.usedAt = Date.now();
			if (markRight && check.found && check.almost && !it.grade) {
				// Close: it counts as practice, but as hard.
				it.open = true;
				this.grade(it, HARD, true);
				marked.almost.push(check.word);
			} else if (markWrong && check.found && !check.right && !check.almost) {
				// Used wrong again: it counts again, even when it was answered a moment ago.
				if (it.grade) Object.assign(it, { grade: null, days: 0 });
				it.open = true;
				this.grade(it, WRONG, true);
				marked.wrong.push(check.word);
			} else if (markRight && check.found && check.right && !it.grade) {
				// Writing with the word is the practice: used right counts as right.
				it.open = true;
				this.grade(it, RIGHT, true);
				marked.right.push(check.word);
			}
		}
		// The words you used come first, together: not mixed with ones you did not use.
		const used = (i: Item) => (i.usage?.found ? 0 : 1);
		this.items.sort((a, b) => used(a) - used(b));
		this.placeChecked();
		this.draw();
		this.bodyEl.querySelector(".sw-usage")?.closest(".sw-thing")?.scrollIntoView({ block: "nearest" });
		return marked;
	}

	/**
	 * A paragraph checked before: its results go on the rows in your list, closed. The label says Right,
	 * Almost or Wrong; open a row to read why. Rows not in the list join it. Nothing is graded again.
	 */
	showSaved(turns: Turn[], checks: { id: string; check: WordCheck }[]) {
		this.leaveSaved();
		const by = new Map(checks.map((c) => [c.id, c.check]));
		if (!this.hasList) this.items = [];
		const have = new Set(this.items.map((i) => i.topic.id));
		for (const t of turns) if (!have.has(t.topic.id)) this.items.push({ ...t, file: null, marker: "", open: false, answer: "", noteText: "", ai: null, aiBusy: false, grade: null, days: 0 });
		for (const it of this.items) {
			const c = by.get(it.topic.id);
			if (!c || it.open) continue;
			it.usage = c;
			it.peek = false;
		}
		// The words you used here come first, together.
		const used = (i: Item) => (by.get(i.topic.id)?.found ? 0 : 1);
		this.items.sort((a, b) => used(a) - used(b));
		this.placeChecked();
		this.draw();
		this.bodyEl.scrollTop = 0;
	}

	/**
	 * A topic check made before, for the same paragraph: its row in the list drops down with AI's answer.
	 * AI is not asked again. A row not in the list joins it.
	 */
	async showTopicCheck(turn: Turn, answer: string, ai: AiCheck | null) {
		this.leaveSaved();
		if (!this.hasList) this.start([turn]);
		else this.addTurns([turn]);
		const it = this.items.find((i) => i.topic.id === turn.topic.id);
		if (!it) return;
		for (const o of this.items) o.open = false;
		const raw = it.topic.file ? await this.app.vault.cachedRead(it.topic.file) : "";
		it.noteText = it.topic.part ? sectionUnder(raw, it.topic.part) : raw;
		it.answer = answer;
		it.ai = ai;
		it.peek = false;
		it.open = true;
		it.fromNote = true;
		this.markUsed(it);
		this.draw();
		await this.app.workspace.revealLeaf(this.leaf);
		this.bodyEl.querySelector(".is-open")?.scrollIntoView({ block: "nearest" });
	}

	/** Closes a thing that is open. An AI pick in it stays as it is. */
	closeItem(id: string) {
		const it = this.items.find((i) => i.topic.id === id && i.open);
		if (!it) return;
		it.open = false;
		it.aiBefore = undefined;
		this.draw();
	}

	/** A saved paragraph or an open topic is on screen. */
	showing(): boolean {
		return !!this.saved || this.items.some((i) => i.open);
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
		const back = bar.createDiv({ cls: "clickable-icon nav-action-button", attr: { "aria-label": "Back to my list", role: "button", tabindex: "0", "data-sidebar-jump-back": "" } });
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
		// The meaning you are learning, to hold the result up against, and the word note, one click away.
		const o = it.topic.obsi;
		if (!o || o.kind !== "word") return;
		const meaningAt = box.createDiv({ cls: "sw-usage-label", text: "Meaning" });
		const meaningText = box.createDiv({ cls: "sw-usage-value", text: wholeMeaning(o.meaning ?? "") });
		if (!o.meaning) {
			meaningAt.hide();
			meaningText.hide();
		}
		void this.plugin.wordCard(o).then((n) => {
			if (!box.isConnected) return;
			if (n?.card.mine) {
				meaningText.setText(n.card.mine);
				meaningAt.show();
				meaningText.show();
			}
			const f = this.app.vault.getFileByPath(this.plugin.wordNotePath(o.word));
			if (!f) return;
			box.createDiv({ cls: "sw-usage-label", text: "Word note" });
			const link = box.createDiv({ cls: "sw-usage-value" }).createEl("a", { cls: "internal-link", text: f.basename, href: f.path });
			link.dataset.href = f.path;
			wireLinks(this.app, box, f.path, this);
		});
	}

	/** Settings → AI check → Let AI pick: AI's grade is given. The row stays open, so you can read why and change it. */
	private aiPick(it: Item) {
		if (!it.ai || it.grade || !it.open || !this.simple || !this.plugin.settings.ai.autoGrade) return;
		const g = it.ai.grade >= RIGHT ? RIGHT : WRONG;
		it.aiBefore = this.plugin.gradeBefore(it.topic);
		it.undo = it.aiBefore;
		it.days = this.plugin.grade(it.topic, it.prompt.kind, g);
		it.grade = g;
	}

	/** `quiet`: graded by Check my words. It closes, and nothing else opens. */
	private grade(it: Item, g: Grade, quiet = false) {
		if (!it.open && !(it.peek && it.grade)) return;
		// Only a topic from your writing becomes the one on top. A word you review goes down with the done ones.
		if (it.fromNote) this.markUsed(it);
		else it.usedAt = Date.now();
		if (it.grade) {
			// A grade can change while it is in the list: the card goes back first, then the new grade is given.
			const before = it.aiBefore ?? it.undo;
			if (!before) return;
			it.aiBefore = undefined;
			it.undo = before;
			if (g !== it.grade) {
				this.plugin.undoGrade(it.topic, before);
				it.days = this.plugin.grade(it.topic, it.prompt.kind, g);
				it.grade = g;
			}
			// Changed from what Check my words showed: it stays as it is, and nothing else opens.
			if (!it.open) {
				this.draw();
				return;
			}
			this.afterGrade(it, quiet);
			return;
		}
		it.undo = this.plugin.gradeBefore(it.topic);
		it.days = this.plugin.grade(it.topic, it.prompt.kind, g);
		it.grade = g;
		this.afterGrade(it, quiet);
		if (!this.running) this.plugin.sessionDone();
	}

	/** Settings → After you grade: it stays open, it closes, or the next one opens. */
	private afterGrade(it: Item, quiet: boolean) {
		if (quiet) {
			it.open = false;
			return;
		}
		const how = this.plugin.settings.afterGrade;
		// Auto: the next one opens only for words and cards. A topic needs your writing first, so it does not open by itself.
		const mode = !this.simple ? "close" : how === "auto" ? (it.fromNote ? "open" : it.topic.obsi ? "next" : "close") : how;
		it.open = mode === "open";
		if (mode === "next") {
			// The next one of the same sort: a word after a word, a topic after a topic.
			const next = this.shownItems().find((i) => i !== it && !i.grade && !this.isLater(i) && !!i.topic.obsi === !!it.topic.obsi);
			if (next) {
				void this.check(next);
				return;
			}
		}
		this.draw();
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
		if (e.key === "Escape" && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) return this.onEscape(e);
		// The pane's key scope (see the constructor) took it already.
		if (e.defaultPrevented) return;
		if (this.gradeKey(e)) e.preventDefault();
		// A button after the rows (Write more, Start, Show all): Up and Down move on, as on the rows.
		const t = e.target as HTMLElement | null;
		if (t?.matches(".sw-idle button") && (e.key === "ArrowUp" || e.key === "ArrowDown") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
			e.preventDefault();
			this.stepRow(t, e.key === "ArrowDown" ? 1 : -1);
		}
	}

	/** The button or link with the keyboard on it, in this pane, is pressed. True when it was. */
	private pressFocused(e: KeyboardEvent): boolean {
		const t = e.target as HTMLElement | null;
		if (!t || !this.contentEl.contains(t) || !t.matches("button, a[href]")) return false;
		// Space is not for links.
		if (e.key === " " && t.tagName === "A") return false;
		t.click();
		return true;
	}

	/** 1 is Wrong and 2 is Right, on the row that is open. True when the key graded it. */
	private gradeKey(e: KeyboardEvent): boolean {
		if (e.ctrlKey || e.metaKey || e.altKey || !/^[12]$/.test(e.key)) return false;
		const target = e.target as HTMLElement | null;
		if (!target || !this.contentEl.contains(target)) return false;
		const tag = target.tagName;
		if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return false;
		// A saved check is to read again: nothing is graded twice.
		const it = this.saved ? undefined : this.items.find((i) => i.open);
		if (!it) return false;
		this.grade(it, e.key === "1" ? WRONG : RIGHT);
		return true;
	}

	/**
	 * Escape: the row the keyboard is on closes, if it is open. Else back to your note, as from the file list.
	 * Another plugin (Sidebar Jump) may take you back itself: then the keyboard has left, and this does nothing.
	 */
	private onEscape(e: KeyboardEvent) {
		const target = e.target as HTMLElement | null;
		const tag = target?.tagName;
		if (tag === "INPUT" || tag === "TEXTAREA") return;
		// This Escape closed a menu (Obsidian closes it first): that is all it does.
		if (Date.now() - this.menuHidAt < 300 || this.contentEl.doc.querySelector(".menu")) return;
		const id = target?.closest<HTMLElement>(".sw-thing")?.dataset.swId;
		const it = id ? [...(this.saved?.items ?? []), ...this.items].find((i) => i.topic.id === id) : undefined;
		if (it && (it.open || (it.peek && it.usage))) {
			e.preventDefault();
			this.toggleThing(it);
			return;
		}
		window.setTimeout(() => {
			if (!this.contentEl.contains(this.contentEl.doc.activeElement)) return;
			const view = this.lastNote(null);
			if (view) this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
		}, 0);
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

/** Where a topic is from: "Word from Dune", "Highlight from ObsiTube", "From School/Heart". */
export function topicSource(t: Topic): string {
	const o = t.obsi;
	if (o) {
		const src = o.source || o.app || (o.file ? o.file.replace(/^.*\//, "").replace(/\.md$/, "") : "");
		return src ? `${obsiKind(o)} from ${src}` : obsiKind(o);
	}
	return t.file ? `From ${t.file.path.replace(/\.md$/, "")}` : "Idea";
}

/** "Word · Dune", "Card", "Quote · Socrates". */
function obsiLabel(o: ObsiItem | null): string {
	if (!o) return "";
	const what = obsiKind(o);
	return o.source ? `${what} · ${o.source}` : what;
}

/**
 * In a menu, j and k move down and up, like the arrow keys. The keys work only while the menu is open.
 * A menu keeps one hide callback only: give yours here as `onHide`, not to m.onHide.
 */
function menuVimKeys(m: Menu, doc: Document, onHide?: () => void) {
	// j and k move, h goes back out of a menu inside a menu, l goes in (or picks, on a plain item).
	const keys: Record<string, string> = { j: "ArrowDown", k: "ArrowUp", h: "ArrowLeft", l: "ArrowRight" };
	const onKey = (e: KeyboardEvent) => {
		let to = keys[e.key];
		// Another plugin (Sidebar Jump) may have moved the menu for this key already: then one key moved two rows.
		if (!to || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		if (to === "ArrowRight") {
			const on = [...doc.querySelectorAll<HTMLElement>(".menu-item.selected")].pop();
			if (on && !on.hasClass("has-submenu")) to = "Enter";
		}
		e.preventDefault();
		e.stopImmediatePropagation();
		doc.dispatchEvent(new KeyboardEvent("keydown", { key: to, code: to, bubbles: true, cancelable: true }));
	};
	doc.addEventListener("keydown", onKey, true);
	m.onHide(() => {
		doc.removeEventListener("keydown", onKey, true);
		onHide?.();
	});
	enterOpensSub(m);
}

type MenuKey = { key: string | null; func: (e: KeyboardEvent, ctx: unknown) => unknown };
/**
 * Enter on a row with a menu inside opens that menu, as the right arrow does. Obsidian's own Enter closes
 * every menu there. Obsidian takes the key before any page listener, so this changes the menu's own Enter.
 * The parts used are not in Obsidian's typings: when they are missing, Enter stays as it is.
 */
function enterOpensSub(m: Menu) {
	const inner = m as unknown as { scope?: { keys?: MenuKey[] }; dom?: HTMLElement };
	const keys = inner.scope?.keys;
	const enter = keys?.find((k) => k.key === "Enter");
	const right = keys?.find((k) => k.key === "ArrowRight");
	if (!enter || !right || (enter as { swDone?: boolean }).swDone) return;
	const own = enter.func;
	enter.func = (e, ctx) => (inner.dom?.querySelector(".menu-item.selected")?.hasClass("has-submenu") ? right.func(e, ctx) : own(e, ctx));
	(enter as { swDone?: boolean }).swDone = true;
}
