// Explain a word: the full dictionary entry and a deeper AI note, in a pop-up at the mouse.
import { ButtonComponent, requestUrl, Scope, type App } from "obsidian";
import { focusBack, focusLost } from "./focusBack";

export interface DictSense {
	pos: string;
	defs: { def: string; example?: string }[];
}

export interface DictEntry {
	word: string;
	phonetic?: string;
	origin?: string;
	senses: DictSense[];
	synonyms: string[];
	/** The page it comes from (Wiktionary). */
	source?: string;
}

/** The whole entry from dictionaryapi.dev: every part of speech, up to 4 meanings each. */
export function parseDictEntry(json: unknown): DictEntry | null {
	if (!Array.isArray(json) || !json.length) return null;
	const list = json as Record<string, unknown>[];
	const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
	const out: DictEntry = { word: str(list[0].word), senses: [], synonyms: [] };
	for (const e of list) {
		if (!out.phonetic) out.phonetic = str(e.phonetic) || (Array.isArray(e.phonetics) ? (e.phonetics as Record<string, unknown>[]).map((p) => str(p?.text)).find(Boolean) : "") || undefined;
		if (!out.origin && str(e.origin)) out.origin = str(e.origin);
		const src = Array.isArray(e.sourceUrls) ? (e.sourceUrls as unknown[]).find((u): u is string => typeof u === "string" && /^https:\/\//.test(u)) : undefined;
		if (!out.source && src) out.source = src;
		for (const m of Array.isArray(e.meanings) ? (e.meanings as Record<string, unknown>[]) : []) {
			const pos = str(m.partOfSpeech);
			let sense = out.senses.find((s) => s.pos === pos);
			if (!sense) out.senses.push((sense = { pos, defs: [] }));
			for (const d of Array.isArray(m.definitions) ? (m.definitions as Record<string, unknown>[]) : []) {
				const def = str(d?.definition);
				if (def && sense.defs.length < 4 && !sense.defs.some((x) => x.def === def)) sense.defs.push({ def, ...(str(d.example) ? { example: str(d.example) } : {}) });
			}
			for (const s of Array.isArray(m.synonyms) ? (m.synonyms as unknown[]) : []) if (typeof s === "string" && !out.synonyms.includes(s)) out.synonyms.push(s);
		}
	}
	out.senses = out.senses.filter((s) => s.defs.length);
	return out.senses.length ? out : null;
}

const entries = new Map<string, DictEntry | null>();

export async function fetchDictEntry(word: string): Promise<DictEntry | null> {
	const k = word.trim().toLowerCase();
	if (entries.has(k)) return entries.get(k) ?? null;
	if (!navigator.onLine) return null;
	try {
		const r = await Promise.race([requestUrl({ url: `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(k)}`, throw: false }), sleep(6000).then(() => null)]);
		const e = r && r.status === 200 ? parseDictEntry(r.json) : null;
		if (r) entries.set(k, e);
		return e;
	} catch {
		return null;
	}
}

/** The word at a place in a line of text: letters, with ' and - inside. */
export function wordAt(line: string, ch: number): string {
	const isW = (c: string | undefined) => !!c && /[\p{L}'’-]/u.test(c);
	let a = ch;
	let b = ch;
	if (!isW(line[a]) && isW(line[a - 1])) a = b = ch - 1;
	if (!isW(line[a])) return "";
	while (a > 0 && isW(line[a - 1])) a--;
	while (b < line.length && isW(line[b])) b++;
	return line.slice(a, b).replace(/^['’-]+|['’-]+$/g, "");
}

export interface AiExplain {
	nuance: string;
	use: string;
	roots: string;
	here: string;
}

export interface ExplainParts {
	word: string;
	/** As written in the note, when another form. */
	written?: string;
	mine?: string;
	sentence?: string;
	dict: Promise<DictEntry | null>;
	ai: Promise<AiExplain | null> | null;
	/** The word note's close words, when it has a note: they show in place of the dictionary's synonyms. */
	like?: Promise<string[] | null>;
	/** The word note: open it, or make it. */
	note?: { exists: boolean; open: () => void; make: (() => Promise<boolean>) | null };
}

/** The pop-up. Esc, a click outside, or the hotkey again closes it. */
export class ExplainPopup {
	private static open: ExplainPopup | null = null;
	readonly el: HTMLElement;
	private off: () => void;

	static closeOpen(): boolean {
		if (!ExplainPopup.open) return false;
		ExplainPopup.open.close();
		return true;
	}

	/** Where the keyboard was when it opened: it goes back there when the pop-up closes. */
	private from: HTMLElement | null;

	constructor(
		private app: App,
		x: number,
		y: number,
		p: ExplainParts,
	) {
		ExplainPopup.closeOpen();
		ExplainPopup.open = this;
		this.from = activeDocument.activeElement as HTMLElement | null;
		const el = (this.el = activeDocument.body.createDiv({ cls: "popover hover-popover sw-explain" }));
		const top = el.createDiv({ cls: "sw-explain-top" });
		top.createSpan({ cls: "sw-explain-word", text: p.word });
		const say = top.createSpan({ cls: "sw-explain-say" });
		if (p.written && p.written.toLowerCase() !== p.word.toLowerCase()) el.createDiv({ cls: "sw-explain-note", text: `Written as "${p.written}"` });
		if (p.note) {
			const n = p.note;
			if (n.exists || n.make) {
				const b = new ButtonComponent(el.createDiv({ cls: "sw-explain-bar" })).setButtonText(n.exists ? "Open word note" : "Make word note").onClick(() => {
					if (n.exists) {
						this.close();
						n.open();
						return;
					}
					b.setDisabled(true);
					b.setButtonText("Making it…");
					void n.make?.().then((ok) => {
						if (!ok) {
							b.setButtonText("Could not make it");
							return;
						}
						this.close();
						n.open();
					});
				});
			}
		}
		if (p.mine) this.part("Your meaning").createDiv({ text: p.mine });
		const dictBox = this.part("Dictionary");
		dictBox.createDiv({ cls: "sw-explain-wait", text: "Looking it up…" });
		let aiBox: HTMLElement | null = null;
		if (p.ai) {
			aiBox = this.part("Deeper");
			aiBox.createDiv({ cls: "sw-explain-wait", text: "Asking AI…" });
		}
		this.place(x, y);
		void Promise.all([p.dict, p.like ?? null]).then(([d, like]) => {
			dictBox.empty();
			if (!d) {
				dictBox.createDiv({ cls: "sw-explain-wait", text: navigator.onLine ? "Not in the dictionary." : "Offline." });
				if (like?.length) dictBox.createDiv({ cls: "sw-explain-like", text: `Close words (word note): ${like.slice(0, 8).join(", ")}` });
				this.place(x, y);
				return;
			}
			if (d.phonetic) say.setText(d.phonetic);
			for (const s of d.senses) {
				dictBox.createDiv({ cls: "sw-explain-pos", text: s.pos });
				const ol = dictBox.createEl("ol");
				for (const x of s.defs) {
					const li = ol.createEl("li", { text: x.def });
					if (x.example) li.createDiv({ cls: "sw-explain-ex", text: `"${x.example}"` });
				}
			}
			if (like?.length) dictBox.createDiv({ cls: "sw-explain-like", text: `Close words (word note): ${like.slice(0, 8).join(", ")}` });
			else if (d.synonyms.length) dictBox.createDiv({ cls: "sw-explain-like", text: `Like: ${d.synonyms.slice(0, 8).join(", ")}` });
			if (d.origin) dictBox.createDiv({ cls: "sw-explain-like", text: `From: ${d.origin}` });
			this.place(x, y);
		});
		void p.ai?.then((a) => {
			if (!aiBox) return;
			aiBox.empty();
			if (!a) {
				aiBox.createDiv({ cls: "sw-explain-wait", text: "AI did not answer." });
				return;
			}
			const row = (label: string, text: string) => {
				if (!text) return;
				const r = aiBox.createDiv({ cls: "sw-explain-row" });
				r.createSpan({ cls: "sw-explain-label", text: label });
				r.createSpan({ text });
			};
			row("Feel", a.nuance);
			row("Use", a.use);
			row("Roots", a.roots);
			row("Here", a.here);
			this.place(x, y);
		});
		// Escape closes it, wherever the keyboard is: in the note, or in the pop-up (Sidebar Jump's
		// "Jump to the pop-up"). A key scope of its own is asked before the note and other plugins.
		const scope = new Scope(app.scope);
		scope.register([], "Escape", () => {
			this.close();
			return false;
		});
		app.keymap.pushScope(scope);
		const down = (e: MouseEvent) => {
			if (!el.contains(e.target as Node)) this.close();
		};
		activeDocument.addEventListener("mousedown", down, true);
		const doc = activeDocument;
		this.off = () => {
			app.keymap.popScope(scope);
			doc.removeEventListener("mousedown", down, true);
		};
	}

	private part(name: string): HTMLElement {
		const box = this.el.createDiv({ cls: "sw-explain-part" });
		box.createDiv({ cls: "sw-explain-head", text: name });
		return box.createDiv();
	}

	/** Under the mouse, kept on the screen. */
	private place(x: number, y: number) {
		const w = this.el.offsetWidth;
		const h = this.el.offsetHeight;
		// The window the pop-up is in: a pop-out window has its own size.
		const win = this.el.win;
		const left = Math.max(8, Math.min(x - 20, win.innerWidth - w - 8));
		const below = y + 18;
		const top = below + h + 8 <= win.innerHeight ? below : Math.max(8, y - h - 12);
		this.el.style.left = `${left}px`;
		this.el.style.top = `${top}px`;
	}

	close() {
		this.off();
		const inside = this.el.contains(activeDocument.activeElement);
		this.el.remove();
		if (ExplainPopup.open === this) ExplainPopup.open = null;
		// The keyboard was in the pop-up: back to where it was before.
		if (inside || focusLost()) {
			if (this.from?.isConnected) this.from.focus({ preventScroll: true });
			else focusBack(this.app, 0);
		}
	}
}
