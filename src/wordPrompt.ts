// "Add a word": Obsidian's own prompt, like the Quick switcher. Type a word, even with a typo. Your saved
// words come first, then dictionary words spelled like it, each with its meaning. Enter saves the word.
import { Notice, requestUrl, SuggestModal } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { focusBack } from "./focusBack";
import { dictionaryWords, looseMatch, type DictWord } from "./cards";
import { pickerKeys } from "./pickerKeys";

interface Row {
	word: string;
	meaning: string;
	/** Already in your words. */
	saved?: boolean;
	/** Just what you typed, not found in the dictionary. */
	own?: boolean;
}

export class WordPrompt extends SuggestModal<Row> {
	/** Only the newest lookup may show. */
	private ask = 0;
	private cache = new Map<string, DictWord[]>();

	constructor(
		private plugin: SpacedWritingPlugin,
		private start = "",
	) {
		super(plugin.app);
		this.modalEl.addClass("sw-word-prompt");
		this.setPlaceholder("Type a word to learn, even with a typo…");
		this.emptyStateText = "No word found.";
		this.setInstructions(pickerKeys("save the word"));
	}

	onOpen() {
		void super.onOpen();
		if (this.start) {
			this.inputEl.value = this.start;
			this.inputEl.dispatchEvent(new Event("input"));
		}
	}

	async getSuggestions(query: string): Promise<Row[]> {
		const q = query.trim();
		if (!q) return [];
		const mine = this.plugin.obsiAll.filter((o) => o.kind === "word");
		const saved: Row[] = looseMatch(
			q,
			mine.map((o) => o.word),
		).map((w) => ({ word: w, meaning: ((o) => o?.shown ?? o?.meaning ?? "")(mine.find((o) => o.word === w)), saved: true }));
		const n = ++this.ask;
		let dict = this.cache.get(q.toLowerCase());
		if (!dict && q.length >= 2) {
			// Wait a moment, so each key press does not ask the dictionary.
			await sleep(200);
			if (n !== this.ask) return saved;
			dict = await lookUpSpelling(q);
			this.cache.set(q.toLowerCase(), dict);
		}
		const have = new Set(saved.map((s) => s.word.toLowerCase()));
		const rows: Row[] = [
			...saved,
			...(dict ?? [])
				.filter((d) => !have.has(d.word.toLowerCase()))
				.slice(0, 6)
				.map((d) => ({ word: d.word, meaning: d.meaning })),
		];
		// Last: the word just as you typed it, for a name or a word the dictionary does not know.
		if (!rows.some((r) => r.word.toLowerCase() === q.toLowerCase())) rows.push({ word: q, meaning: "", own: true });
		return rows;
	}

	renderSuggestion(r: Row, el: HTMLElement) {
		el.addClass("mod-complex");
		const content = el.createDiv({ cls: "suggestion-content" });
		content.createDiv({ cls: "suggestion-title", text: r.own ? `Save "${r.word}"` : r.word });
		const note = r.own ? "As you typed it, with no meaning." : r.meaning;
		if (note) content.createDiv({ cls: "suggestion-note", text: note });
		if (r.saved) el.createDiv({ cls: "suggestion-aux" }).createSpan({ cls: "suggestion-flair", text: "Saved" });
	}

	onChooseSuggestion(r: Row) {
		if (r.saved) {
			new Notice(`"${r.word}" is in your words already.`);
			return;
		}
		void this.plugin.addWord(r.word, r.meaning).then((ok) => ok && new Notice(`Added "${r.word}" ${this.plugin.wordsGoTo()}.`));
	}

	onClose() {
		super.onClose();
		focusBack(this.app);
	}
}

/** Dictionary words spelled like the typed one ("ephemral" gives "ephemeral"), with a short meaning. Empty when offline. */
async function lookUpSpelling(typed: string): Promise<DictWord[]> {
	try {
		const req = requestUrl({ url: `https://api.datamuse.com/words?sp=${encodeURIComponent(typed)}&md=df&max=12` });
		req.catch(() => undefined);
		const r = await Promise.race([req, new Promise<null>((ok) => window.setTimeout(() => ok(null), 5000))]);
		return r ? dictionaryWords(r.json) : [];
	} catch {
		return [];
	}
}
