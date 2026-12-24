// My words: every saved word in one place, with your progress at the top. Search, open one to see more,
// change its meaning, say you know it, or delete it.
import { ButtonComponent, Component, DropdownComponent, type HoverParent, type HoverPopover, MarkdownRenderer, Modal, Notice, SearchComponent, setIcon, TextAreaComponent } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { wireLinks } from "./links";
import { noteMeaning, quoteOf, type ObsiItem } from "./obsi";
import { plural } from "./text";
import { shownSynonyms, wordStats, wordStatus, type WordStatus } from "./words";
import { WordPrompt } from "./wordPrompt";

type Filter = "all" | WordStatus;

const STATUS_NAME: Record<WordStatus, string> = { new: "New", learning: "Learning", known: "Known" };
/** Only this many rows are drawn at once. Search finds the rest. */
const MAX_ROWS = 200;

export class WordsModal extends Modal implements HoverParent {
	/** Page preview of the word note link. */
	hoverPopover: HoverPopover | null = null;
	/** Owns what MarkdownRenderer draws here. */
	private comp = new Component();
	private query = "";
	/** The search as you typed it, for Add. */
	private typed = "";
	private filter: Filter = "all";
	private openId = "";
	private statsEl!: HTMLElement;
	private listEl!: HTMLElement;

	constructor(private plugin: SpacedWritingPlugin) {
		super(plugin.app);
		this.modalEl.addClass("sw-words-modal");
	}

	onOpen() {
		this.setTitle("My words");
		this.comp.load();
		const { contentEl } = this;
		this.statsEl = contentEl.createDiv({ cls: "sw-words-stats" });
		const bar = contentEl.createDiv({ cls: "sw-words-bar" });
		const search = new SearchComponent(bar).setPlaceholder("Search words and meanings…").onChange((q) => {
			this.typed = q.trim();
			this.query = this.typed.toLowerCase();
			this.drawList();
		});
		// Enter with no word found: add what you typed.
		search.inputEl.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" || !this.typed || this.listEl.querySelector(".sw-words-row")) return;
			e.preventDefault();
			this.add(this.typed);
		});
		new DropdownComponent(bar)
			.addOptions({ all: "All", new: "New", learning: "Learning", known: "Known" })
			.setValue(this.filter)
			.onChange((v) => {
				this.filter = v as Filter;
				this.drawList();
			});
		new ButtonComponent(bar)
			.setIcon("plus")
			.setTooltip("Add a word")
			.onClick(() => this.add(this.typed));
		this.listEl = contentEl.createDiv({ cls: "sw-words-list", attr: { "data-sidebar-jump-scroll": "" } });
		this.draw();
		window.setTimeout(() => search.inputEl.focus(), 0);
	}

	onClose() {
		this.comp.unload();
		this.contentEl.empty();
	}

	/** Opens Add a word with [word] typed in, so you can pick the right spelling and meaning. */
	private add(word: string) {
		this.close();
		new WordPrompt(this.plugin, word).open();
	}

	private status(o: ObsiItem): WordStatus {
		return wordStatus(this.plugin.data.cards[o.id], this.plugin.isKnown(o));
	}

	private draw() {
		this.drawStats();
		this.drawList();
	}

	private drawStats() {
		const words = this.plugin.myWords();
		const st = wordStats(
			words.map((o) => ({ status: this.status(o), lastAt: this.plugin.data.cards[o.id]?.lastAt ?? 0 })),
			this.plugin.data.days,
			Date.now(),
		);
		this.statsEl.empty();
		const stat = (n: number | string, label: string, cls = "") => {
			const s = this.statsEl.createDiv({ cls: "sw-words-stat " + cls });
			s.createDiv({ cls: "sw-words-stat-n", text: String(n) });
			s.createDiv({ cls: "sw-words-stat-label", text: label });
		};
		stat(st.total, "words");
		stat(st.fresh, "new");
		stat(st.learning, "learning");
		stat(st.known, "known", "is-known");
		stat(st.today, "checked today");
		stat(st.streak, st.streak === 1 ? "day in a row" : "days in a row", st.streak ? "is-streak" : "");
	}

	private drawList() {
		this.listEl.empty();
		const q = this.query;
		const all = this.plugin
			.myWords()
			.filter((o) => this.filter === "all" || this.status(o) === this.filter)
			.filter((o) => !q || o.word.toLowerCase().includes(q) || (o.shown ?? o.meaning).toLowerCase().includes(q))
			.sort((a, b) => a.word.localeCompare(b.word, undefined, { sensitivity: "base" }));
		if (!all.length) {
			const empty = this.listEl.createDiv({ cls: "sw-words-empty", text: this.plugin.myWords().length ? "No word found." : "No words yet." });
			// Not saved yet: one click (or Enter) adds it, with its meaning from the dictionary.
			if (this.typed) {
				new ButtonComponent(empty.createDiv())
					.setCta()
					.setButtonText(`Add "${this.typed}"`)
					.onClick(() => this.add(this.typed));
			}
			return;
		}
		for (const o of all.slice(0, MAX_ROWS)) this.drawRow(o);
		if (all.length > MAX_ROWS) this.listEl.createDiv({ cls: "sw-words-empty", text: `${plural(all.length - MAX_ROWS, "more word")}. Search to find them.` });
	}

	private drawRow(o: ObsiItem) {
		const info = this.plugin.wordInfo(o);
		const status = this.status(o);
		const open = this.openId === o.id;
		const row = this.listEl.createDiv({ cls: "sw-words-row" + (open ? " is-open" : "") });
		// For Sidebar Jump: one stop for each word, and Enter opens it, the same as a click.
		const head = row.createDiv({ cls: "sw-words-head", attr: { role: "button", tabindex: "0", "aria-expanded": String(open), "data-sidebar-jump-row": "", "data-sidebar-jump-open": "", "data-sidebar-jump-label": o.word } });
		const top = head.createDiv({ cls: "sw-words-top" });
		top.createSpan({ cls: "sw-words-word", text: o.word });
		if (info?.pos) top.createSpan({ cls: "sw-words-pos", text: info.pos });
		top.createSpan({ cls: `sw-words-status is-${status}`, text: STATUS_NAME[status] });
		const meaning = o.shown ?? (o.meaning && o.meaning !== "?" ? o.meaning : (info?.meaning ?? ""));
		if (meaning && !open) head.createDiv({ cls: "sw-words-meaning", text: meaning });
		const toggle = () => {
			this.openId = open ? "" : o.id;
			this.drawList();
			// Look it up when it has no details yet, then show them.
			if (!open && !info?.v) void this.plugin.lookUpWord(o.word).then((got) => got && this.openId === o.id && this.drawList());
		};
		head.addEventListener("click", toggle);
		head.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			toggle();
		});
		if (!open) return;

		const body = row.createDiv({ cls: "sw-words-body" });
		if (info?.phonetic) body.createDiv({ cls: "sw-words-muted", text: info.phonetic });
		const area = new TextAreaComponent(body).setValue(o.meaning === "?" ? "" : o.meaning).setPlaceholder(info?.meaning ? `No meaning saved. The dictionary says: ${info.meaning}` : "The meaning, in your own words");
		area.inputEl.addClass("sw-words-edit");
		area.inputEl.rows = 2;
		if (o.shown) body.createDiv({ cls: "sw-words-muted", text: `Shown as: ${o.shown}` });
		if (info?.example) {
			const ex = body.createDiv();
			ex.createSpan({ cls: "sw-words-muted", text: "Example: " });
			ex.createEl("em", { text: info.example });
		}
		const syns = shownSynonyms(info);
		const syn = syns.length ? body.createDiv() : null;
		if (syn) {
			syn.createSpan({ cls: "sw-words-muted", text: "Like: " });
			syn.appendText(syns.slice(0, 8).join(", "));
		}
		// The word note, when there is one: the meaning that fits where you met the word, and its close
		// words in place of the dictionary's synonyms.
		const fromNote = body.createDiv();
		void this.plugin.wordCard(o).then(async (n) => {
			if (!n) return;
			syn?.remove();
			const m = noteMeaning(o, n.card);
			if (m.def && m.def !== o.meaning) {
				const d = fromNote.createDiv();
				d.createSpan({ cls: "sw-words-muted", text: "Here it means: " });
				d.appendText(m.def);
			}
			if (n.card.like.length) {
				const d = fromNote.createDiv();
				d.createSpan({ cls: "sw-words-muted", text: "Close words: " });
				d.appendText(n.card.like.map((l) => l.word).join(", "));
			}
			const link = fromNote.createDiv();
			await MarkdownRenderer.render(this.app, n.link, link, this.plugin.cardsPath(), this.comp);
			wireLinks(this.app, link, this.plugin.cardsPath(), this, () => this.close());
		});
		if (o.context) body.createDiv({ cls: "sw-words-context", text: quoteOf(o) });
		const card = this.plugin.data.cards[o.id];
		if (card?.lastAt) body.createDiv({ cls: "sw-words-muted", text: `Next: ${new Date(card.due).toLocaleDateString()}` });

		const buttons = body.createDiv({ cls: "sw-words-buttons" });
		new ButtonComponent(buttons)
			.setButtonText("Save meaning")
			.setCta()
			.onClick(async () => {
				const m = area.getValue().trim();
				if (!m || m === o.meaning) return;
				if (await this.plugin.editMeaning(o, m)) new Notice(`Saved the meaning of "${o.word}".`);
				else new Notice(`Could not change "${o.word}". Change it in ${this.plugin.cardsPath()}.`);
				this.draw();
			});
		const known = this.plugin.isKnown(o);
		const k = new ButtonComponent(buttons).setButtonText(known ? "Learn it again" : "I know it").onClick(async () => {
			await this.plugin.setKnown(o, !known);
			this.draw();
		});
		k.buttonEl.prepend(createSpan({ cls: "sw-words-btn-icon" }, (s) => setIcon(s, known ? "rotate-ccw" : "check-check")));
		if (this.plugin.canDelete(o))
			new ButtonComponent(buttons)
				.setButtonText("Delete")
				.setDestructive()
				.onClick(async () => {
					this.openId = "";
					await this.plugin.deleteItem(o);
					this.draw();
				});
	}
}
