// The writing session: one tab. It asks a question, you write, then you check and grade.
import { ItemView, Keymap, MarkdownRenderer, Notice, Platform, setIcon, TFile, type WorkspaceLeaf } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { daysLabel, newCard, preview, shortDays, type Grade } from "./fsrs";
import { itemText, type ObsiItem } from "./obsi";
import type { Prompt } from "./prompts";
import type { AiCheck } from "./settings";
import { noteBody, plural } from "./text";

export const VIEW_TYPE = "spaced-writing-session";

const GRADES: { g: Grade; name: string }[] = [
	{ g: 1, name: "Again" },
	{ g: 2, name: "Hard" },
	{ g: 3, name: "Good" },
	{ g: 4, name: "Easy" },
];

/** Something to write about: a topic note, or a word, card or quote from the Obsi apps. */
export interface Topic {
	/** The key for its schedule: the note path, or "obsi:<word>". */
	id: string;
	title: string;
	file: TFile | null;
	obsi: ObsiItem | null;
}

export interface Turn {
	topic: Topic;
	prompt: Prompt;
}

type Stage = "idle" | "write" | "check" | "saving" | "done";

export class SessionView extends ItemView {
	private turns: Turn[] = [];
	private at = 0;
	private stage: Stage = "idle";
	private answer = "";
	private noteText = "";
	private aiCheck: AiCheck | null = null;
	private aiBusy = false;
	private done = 0;
	private gradeBtns: HTMLButtonElement[] = [];
	private textarea: HTMLTextAreaElement | null = null;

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
		return "Writing session";
	}

	getIcon() {
		return "pen-line";
	}

	async onOpen() {
		this.contentEl.addClass("sw-view");
		this.registerDomEvent(this.contentEl, "keydown", (e) => this.onKey(e));
		this.draw();
	}

	async onClose() {
		this.contentEl.empty();
	}

	/** Starts a session with these turns. */
	start(turns: Turn[]) {
		this.turns = turns;
		this.at = 0;
		this.done = 0;
		this.begin();
	}

	/** Back to the start screen, for example after settings change. */
	refresh() {
		if (this.stage === "idle" || this.stage === "done") this.draw();
	}

	/** When a topic note is renamed or deleted during a session. */
	fileGone(file: TFile) {
		if (this.turns.some((t) => t.topic.file === file) && this.stage !== "idle") {
			this.turns = this.turns.filter((t, i) => t.topic.file !== file || i < this.at);
			if (this.at >= this.turns.length) this.stage = "done";
			this.draw();
		}
	}

	private get turn(): Turn | undefined {
		return this.turns[this.at];
	}

	private begin() {
		this.answer = "";
		this.noteText = "";
		this.aiCheck = null;
		this.aiBusy = false;
		this.stage = this.turn ? "write" : "done";
		this.draw();
	}

	private draw() {
		const el = this.contentEl;
		el.empty();
		this.gradeBtns = [];
		this.textarea = null;
		const wrap = el.createDiv({ cls: "sw-wrap" });
		if (this.stage === "idle") this.drawIdle(wrap);
		else if (this.stage === "done") this.drawDone(wrap);
		else this.drawTurn(wrap);
	}

	private drawIdle(wrap: HTMLElement) {
		const { due, fresh, total } = this.plugin.counts();
		if (!total) {
			wrap.createEl("p", { cls: "sw-lead", text: "No topics yet." });
			wrap.createEl("p", { cls: "sw-muted", text: `Add the tag #${this.plugin.tagName()} to a note to make it a topic. Or run "Add or remove this note as a topic" on a note.` });
			return;
		}
		const lead = due ? `${plural(due, "topic")} to write about.` : fresh ? "Nothing due. New topics are waiting." : "Nothing to write now.";
		wrap.createEl("p", { cls: "sw-lead", text: lead });
		wrap.createEl("p", { cls: "sw-muted", text: `${plural(total, "topic")} in all. ${fresh} not written about yet.` });
		if (due || fresh) {
			const b = wrap.createEl("button", { cls: "mod-cta", text: "Start", attr: { type: "button" } });
			b.addEventListener("click", () => this.plugin.startSession());
		} else {
			const next = this.plugin.nextDueLabel();
			if (next) wrap.createEl("p", { cls: "sw-muted", text: `Next topic: ${next}.` });
		}
	}

	private drawDone(wrap: HTMLElement) {
		wrap.createEl("p", { cls: "sw-lead", text: this.done ? `Done. You wrote about ${plural(this.done, "topic")}.` : "Done." });
		const { due, fresh } = this.plugin.counts();
		const row = wrap.createDiv({ cls: "sw-row" });
		if (due || fresh) {
			const more = row.createEl("button", { text: "Write more", attr: { type: "button" } });
			more.addEventListener("click", () => this.plugin.startSession());
		} else {
			const next = this.plugin.nextDueLabel();
			if (next) wrap.createEl("p", { cls: "sw-muted", text: `Next topic: ${next}.` });
		}
		const close = row.createEl("button", { text: "Close", attr: { type: "button" } });
		close.addEventListener("click", () => this.leaf.detach());
	}

	private drawTurn(wrap: HTMLElement) {
		const t = this.turn;
		if (!t) return;
		wrap.createDiv({ cls: "sw-progress", text: `${this.at + 1} of ${this.turns.length}` });
		wrap.createDiv({ cls: "sw-prompt", text: t.prompt.text });

		const ta = wrap.createEl("textarea", { cls: "sw-answer", attr: { placeholder: "Write from memory…", rows: "8", spellcheck: "true", "aria-label": "Your answer" } });
		ta.value = this.answer;
		ta.addEventListener("input", () => (this.answer = ta.value));
		this.textarea = ta;

		if (this.stage === "write") {
			const row = wrap.createDiv({ cls: "sw-row" });
			const check = row.createEl("button", { cls: "mod-cta", text: "Check", attr: { type: "button" } });
			if (!Platform.isMobile) check.createSpan({ cls: "sw-key", text: Platform.isMacOS ? "⌘↵" : "Ctrl+Enter" });
			check.addEventListener("click", () => void this.check());
			const skip = row.createEl("button", { text: "Skip", attr: { type: "button", "aria-label": "Skip this topic for now" } });
			skip.addEventListener("click", () => this.skip());
			window.setTimeout(() => ta.focus(), 0);
			return;
		}

		ta.readOnly = true;
		ta.addClass("is-done");
		this.drawNote(wrap, t);
		if (this.plugin.ai.usable() || this.aiCheck) this.drawAi(wrap.createDiv({ cls: "sw-ai" }));
		this.drawGrades(wrap);
	}

	private drawNote(wrap: HTMLElement, t: Turn) {
		const box = wrap.createDiv({ cls: "sw-note" });
		const head = box.createDiv({ cls: "sw-note-head" });
		head.createSpan({ cls: "sw-note-title", text: t.topic.file ? t.topic.title : obsiLabel(t.topic.obsi) });
		const file = t.topic.file;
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
		void MarkdownRenderer.render(this.app, noteBody(this.noteText) || "_(This note is empty.)_", body, file?.path ?? "", this);
	}

	private drawAi(el: HTMLElement) {
		el.empty();
		const c = this.aiCheck;
		if (c) {
			const head = el.createDiv({ cls: "sw-ai-head-line" });
			head.createSpan({ text: "AI suggests " });
			head.createSpan({ cls: "sw-ai-grade", text: GRADES[c.grade - 1].name });
			const list = (items: string[], icon: string, cls: string) => {
				if (!items.length) return;
				const ul = el.createEl("ul", { cls: "sw-ai-list " + cls });
				for (const i of items) {
					const li = ul.createEl("li");
					setIcon(li.createSpan({ cls: "sw-ai-icon" }), icon);
					li.createSpan({ text: i });
				}
			};
			list(c.right, "check", "is-right");
			list(c.missed, "x", "is-missed");
			return;
		}
		if (this.aiBusy) {
			el.createDiv({ cls: "sw-muted", text: "Checking…" });
			return;
		}
		const b = el.createEl("button", { cls: "sw-link-btn", text: "Check with AI", attr: { type: "button" } });
		b.addEventListener("click", () => void this.askAi(el));
		if (this.plugin.ai.lastError) el.createDiv({ cls: "sw-error", text: this.plugin.ai.lastError });
	}

	private drawGrades(wrap: HTMLElement) {
		const t = this.turn;
		if (!t) return;
		const s = this.plugin.settings;
		const card = this.plugin.data.cards[t.topic.id] ?? newCard(Date.now());
		const days = preview(card, Date.now(), s.retention / 100, s.maxDays);
		const row = wrap.createDiv({ cls: "sw-grades", attr: { role: "group", "aria-label": "How well did you know it?" } });
		for (const { g, name } of GRADES) {
			const b = row.createEl("button", { attr: { type: "button", "aria-label": `${name}, next in ${daysLabel(days[g])}` } });
			b.createSpan({ cls: "sw-grade-name", text: name });
			b.createSpan({ cls: "sw-grade-days", text: shortDays(days[g]) + (Platform.isMobile ? "" : ` · ${g}`) });
			if (this.aiCheck?.grade === g) b.addClass("is-suggested");
			b.addEventListener("click", () => void this.grade(g));
			this.gradeBtns.push(b);
		}
		window.setTimeout(() => this.gradeBtns[2]?.focus({ preventScroll: true }), 0);
	}

	private async check() {
		const t = this.turn;
		if (!t || this.stage !== "write") return;
		this.answer = this.textarea?.value ?? this.answer;
		this.noteText = t.topic.file ? await this.app.vault.cachedRead(t.topic.file) : t.topic.obsi ? itemText(t.topic.obsi) : "";
		this.stage = "check";
		this.aiCheck = this.plugin.ai.kept(t.prompt.text, this.noteText, this.answer);
		this.draw();
		if (!this.aiCheck && this.plugin.settings.ai.auto && this.plugin.ai.usable() && this.answer.trim()) {
			const el = this.contentEl.querySelector<HTMLElement>(".sw-ai");
			if (el) void this.askAi(el);
		}
	}

	private async askAi(el: HTMLElement) {
		const t = this.turn;
		if (!t || this.aiBusy) return;
		if (!this.answer.trim()) {
			new Notice("Write something first.");
			return;
		}
		this.aiBusy = true;
		this.drawAi(el);
		const at = this.at;
		const result = await this.plugin.ai.checkAnswer(t.prompt.text, this.noteText, this.answer);
		this.aiBusy = false;
		// The person may have graded and moved on while AI thought.
		if (at !== this.at || this.stage !== "check") return;
		this.aiCheck = result;
		this.drawAi(el);
		const s = this.aiCheck?.grade;
		this.gradeBtns.forEach((b, i) => b.toggleClass("is-suggested", s === i + 1));
	}

	private async grade(g: Grade) {
		const t = this.turn;
		if (!t || this.stage !== "check") return;
		this.stage = "saving";
		try {
			await this.finish(t, g);
		} finally {
			this.done++;
			this.at++;
			this.begin();
		}
	}

	private async finish(t: Turn, g: Grade) {
		const next = this.plugin.grade(t.topic.id, t.prompt.kind, g);
		const c = this.aiCheck;
		const ai = c ? [`AI suggested ${GRADES[c.grade - 1].name}.`, ...c.right.map((r) => "+ " + r), ...c.missed.map((m) => "- " + m)].join("\n") : undefined;
		await this.plugin.save({ topic: t.topic, prompt: t.prompt.text, answer: this.answer, grade: GRADES[g - 1].name, next: daysLabel(next), ai });
	}

	private skip() {
		if (this.stage !== "write") return;
		this.at++;
		this.begin();
	}

	private onKey(e: KeyboardEvent) {
		if (this.stage === "write" && e.key === "Enter" && Keymap.isModEvent(e)) {
			e.preventDefault();
			void this.check();
			return;
		}
		if (this.stage === "check" && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-4]$/.test(e.key)) {
			e.preventDefault();
			void this.grade(Number(e.key) as Grade);
		}
	}
}

/** "Word from ObsiRead", "Card", "Quote". */
function obsiLabel(o: ObsiItem | null): string {
	if (!o) return "";
	const what = o.kind === "word" ? "Word" : o.kind === "card" ? "Card" : "Quote";
	return o.source ? `${what} · ${o.source}` : what;
}
