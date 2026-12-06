// "Add a card": one small window for a word, a card or a quote. It stays open, so you can add many in a row.
// Words: your saved words and spelling suggestions show as you type, so you do not need the exact spelling.
import { Modal, Notice, requestUrl, Setting, type TextAreaComponent, type TextComponent } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { firstMeaning, looseMatch } from "./cards";

type Kind = "word" | "card" | "quote";

interface Suggestion {
	word: string;
	saved: boolean;
}

export class AddCardModal extends Modal {
	private kind: Kind = "word";
	private formEl!: HTMLElement;
	private timer = 0;
	/** Only the newest lookup may change the window. */
	private ask = 0;

	constructor(private plugin: SpacedWritingPlugin) {
		super(plugin.app);
	}

	onOpen() {
		this.setTitle("Add a card");
		this.modalEl.addClass("sw-add-card");
		new Setting(this.contentEl).setName("Kind").addDropdown((d) =>
			d
				.addOptions({ word: "Word", card: "Card", quote: "Quote" })
				.setValue(this.kind)
				.onChange((v) => {
					this.kind = v as Kind;
					this.drawForm();
				}),
		);
		this.formEl = this.contentEl.createDiv();
		this.drawForm();
	}

	onClose() {
		window.clearTimeout(this.timer);
		this.contentEl.empty();
	}

	private drawForm() {
		this.ask++;
		// A new box each time, so no old key handler stays.
		this.formEl.remove();
		this.formEl = this.contentEl.createDiv();
		if (this.kind === "word") this.drawWord();
		else this.drawTwo();
	}

	/** Card: front and back. Quote: the text and where it is from. */
	private drawTwo() {
		const card = this.kind === "card";
		let one!: TextAreaComponent;
		let two!: TextComponent | TextAreaComponent;
		const add = async () => {
			const a = one.getValue().trim();
			const b = two.getValue().trim();
			if (!a || (card && !b)) {
				new Notice(card ? "Write the front and the back." : "Write the quote.");
				return;
			}
			if (await (card ? this.plugin.addCardLine(a, b) : this.plugin.addQuote(a, b))) {
				one.setValue("");
				two.setValue("");
				one.inputEl.focus();
			}
		};
		new Setting(this.formEl)
			.setName(card ? "Front" : "Quote")
			.setClass("sw-add-card-field")
			.addTextArea((t) => {
				one = t;
				t.setPlaceholder(card ? "What is ATP?" : "The unexamined life is not worth living.");
			});
		if (card)
			new Setting(this.formEl)
				.setName("Back")
				.setClass("sw-add-card-field")
				.addTextArea((t) => {
					two = t;
					t.setPlaceholder("The cell's energy");
				});
		else
			new Setting(this.formEl).setName("From").addText((t) => {
				two = t;
				t.setPlaceholder("Socrates");
			});
		this.drawAdd(add, card ? "Saved to Cards.md as Front :: Back." : "Saved to Cards.md.");
		// Ctrl+Enter adds from any box.
		this.formEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				void add();
			}
		});
		window.setTimeout(() => one.inputEl.focus(), 0);
	}

	/** Word: a box with suggestions under it. Pick one to see its meaning, change it if you want, and save. */
	private drawWord() {
		let word!: TextComponent;
		let meaning!: TextAreaComponent;
		let list: Suggestion[] = [];
		let active = -1;
		new Setting(this.formEl).setName("Word").addText((t) => {
			word = t;
			t.setPlaceholder("Type a word, even with a typo");
			t.inputEl.setAttrs({ autocomplete: "off", spellcheck: "false" });
		});
		const sugEl = this.formEl.createDiv({ cls: "sw-add-card-sugs", attr: { role: "listbox" } });
		new Setting(this.formEl)
			.setName("Meaning")
			.setClass("sw-add-card-field")
			.addTextArea((t) => {
				meaning = t;
				t.setPlaceholder("Pick a word to see its meaning, or write your own.");
			});

		const drawList = () => {
			sugEl.empty();
			list.forEach((s, i) => {
				const el = sugEl.createDiv({ cls: "suggestion-item sw-add-card-sug", attr: { role: "option", "aria-selected": String(i === active) } });
				el.toggleClass("is-selected", i === active);
				el.createSpan({ text: s.word });
				if (s.saved) el.createSpan({ cls: "sw-add-card-flair", text: "Saved" });
				el.addEventListener("mousedown", (e) => e.preventDefault());
				el.addEventListener("click", () => void pick(s));
			});
		};
		const pick = async (s: Suggestion) => {
			word.setValue(s.word);
			list = [];
			active = -1;
			drawList();
			const mine = this.plugin.obsiAll.find((o) => o.kind === "word" && o.word.toLowerCase() === s.word.toLowerCase());
			if (mine) {
				meaning.setValue(mine.meaning);
				return;
			}
			const n = ++this.ask;
			meaning.setPlaceholder("Looking it up…");
			const found = await lookUp(s.word);
			if (n !== this.ask) return;
			meaning.setPlaceholder("No meaning found. Write your own.");
			if (found && !meaning.getValue().trim()) meaning.setValue(found);
			meaning.inputEl.focus();
		};
		const search = (typed: string) => {
			window.clearTimeout(this.timer);
			const n = ++this.ask;
			const saved = looseMatch(
				typed,
				this.plugin.obsiAll.filter((o) => o.kind === "word").map((o) => o.word),
			).map((w) => ({ word: w, saved: true }));
			list = saved;
			active = -1;
			drawList();
			if (typed.trim().length < 2) return;
			this.timer = window.setTimeout(() => {
				void spelling(typed.trim()).then((words) => {
					if (n !== this.ask) return;
					const have = new Set(saved.map((s) => s.word.toLowerCase()));
					list = [...saved, ...words.filter((w) => !have.has(w.toLowerCase())).map((w) => ({ word: w, saved: false }))].slice(0, 8);
					drawList();
				});
			}, 250);
		};
		word.onChange((v) => {
			meaning.setValue("");
			search(v);
		});
		word.inputEl.addEventListener("keydown", (e) => {
			if (!list.length) return;
			if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				e.preventDefault();
				active = (active + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
				drawList();
			} else if (e.key === "Enter" && active >= 0) {
				e.preventDefault();
				void pick(list[active]);
			}
		});
		const add = async () => {
			const w = word.getValue().trim();
			if (!w) {
				new Notice("Write a word.");
				return;
			}
			if (await this.plugin.addWord(w, meaning.getValue().trim())) {
				word.setValue("");
				meaning.setValue("");
				list = [];
				drawList();
				word.inputEl.focus();
			}
		};
		this.drawAdd(add, this.plugin.wordsGoTo());
		window.setTimeout(() => word.inputEl.focus(), 0);
	}

	private drawAdd(add: () => Promise<void>, where: string) {
		new Setting(this.formEl)
			.setDesc(where)
			.addButton((b) =>
				b
					.setButtonText("Add")
					.setCta()
					.onClick(() => void add()),
			);
	}
}

/** Spelling suggestions from Datamuse: "ephemral" gives "ephemeral". Empty when offline. */
async function spelling(typed: string): Promise<string[]> {
	try {
		const r = await requestUrl({ url: `https://api.datamuse.com/sug?s=${encodeURIComponent(typed)}&max=8` });
		const j = r.json as { word?: unknown }[];
		return Array.isArray(j) ? j.map((x) => (typeof x.word === "string" ? x.word : "")).filter(Boolean) : [];
	} catch {
		return [];
	}
}

/** A short meaning from Datamuse. Empty when none or offline. */
async function lookUp(word: string): Promise<string> {
	try {
		const r = await requestUrl({ url: `https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&md=d&max=1` });
		return firstMeaning(r.json);
	} catch {
		return "";
	}
}
