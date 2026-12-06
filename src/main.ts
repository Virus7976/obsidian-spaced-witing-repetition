import { MarkdownView, Notice, Platform, Plugin, TFile } from "obsidian";
import { Ai, type AiTarget } from "./ai";
import { AiSetupModal } from "./aiSetup";
import { counts, DAY, daysLabel, newCard, nextDue, pickSession, review, type Grade, type QueueItem } from "./fsrs";
import { itemTitle, mergeItems, obsiRoot, parseCards, parseSync, SYNC_FILE, type ObsiItem } from "./obsi";
import { customKinds, KINDS, pickPrompt, QUOTE_KINDS, remember, WORD_KINDS, type PromptKind } from "./prompts";
import { mergeData, type PluginData, type Settings } from "./settings";
import { SpacedWritingSettingTab } from "./settingsTab";
import { plural } from "./text";
import { hasTag, saveAnswer, tagOf, toggleTopic, topicFiles, type Answer } from "./vaultParts";
import { SessionView, VIEW_TYPE, type Topic, type Turn } from "./view";

export default class SpacedWritingPlugin extends Plugin {
	data!: PluginData;
	ai!: Ai;
	private saveTimer = 0;
	private statusEl: HTMLElement | null = null;
	private settingTab!: SpacedWritingSettingTab;
	private obsiTimer = 0;
	/** Every word, card and quote from the Obsi apps, before Settings filters them. Empty when there are none. */
	obsiAll: ObsiItem[] = [];
	/** Where the Obsi apps keep their notes, like "Obsi". "" when no Obsi app writes to this vault. */
	obsiFolder = "";

	/** The same object as data.settings. */
	settings!: Settings;

	async onload() {
		this.data = mergeData(await this.loadData());
		this.settings = this.data.settings;
		this.ai = new Ai(this.app, () => this.data, () => this.saveSoon());

		this.registerView(VIEW_TYPE, (leaf) => new SessionView(leaf, this));
		this.settingTab = new SpacedWritingSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
		this.addRibbonIcon("pen-line", "Start a writing session", () => this.startSession());

		this.addCommand({ id: "start-session", name: "Start a writing session", callback: () => this.startSession() });
		this.addCommand({
			id: "write-about-note",
			name: "Write about this note",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) void this.writeAbout(file);
				return true;
			},
		});
		this.addCommand({
			id: "toggle-topic",
			name: "Add or remove this note as a topic",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) void this.toggle(file);
				return true;
			},
		});

		this.registerEvent(
			this.app.vault.on("rename", (f, old) => {
				if (!(f instanceof TFile)) return;
				const c = this.data.cards[old];
				if (c) {
					delete this.data.cards[old];
					this.data.cards[f.path] = c;
					this.saveSoon();
				}
			}),
		);
		this.registerEvent(
			this.app.vault.on("delete", (f) => {
				if (!(f instanceof TFile)) return;
				for (const v of this.views()) v.fileGone(f);
				if (this.data.cards[f.path]) {
					delete this.data.cards[f.path];
					this.saveSoon();
				}
			}),
		);
		this.registerEvent(this.app.metadataCache.on("resolved", () => this.updateStatus()));
		// The Obsi apps' files change when a phone syncs. Read them again a moment after.
		const obsiChange = (path: string) => {
			if (SYNC_FILE.test(path) || (this.obsiFolder && path === this.obsiFolder + "/Cards.md")) this.loadObsiSoon();
		};
		this.registerEvent(this.app.vault.on("modify", (f) => obsiChange(f.path)));
		this.registerEvent(this.app.vault.on("create", (f) => obsiChange(f.path)));
		this.registerEvent(this.app.vault.on("delete", (f) => obsiChange(f.path)));
		this.registerEvent(this.app.secretStorage.on("changed", () => this.settingTab.update()));
		this.registerInterval(window.setInterval(() => this.updateStatus(), 10 * 60 * 1000));

		this.app.workspace.onLayoutReady(() => void this.ready());
	}

	onunload() {
		window.clearTimeout(this.saveTimer);
		window.clearTimeout(this.obsiTimer);
		void this.saveData(this.data);
	}

	private async ready() {
		await this.loadObsi();
		if (!Platform.isMobile && this.settings.statusBar) this.makeStatus();
		this.updateStatus();
		if (this.settings.remind) {
			const { due } = this.counts();
			if (due) {
				const frag = createFragment((f) => {
					f.appendText(`${plural(due, "topic")} to write about. `);
					const a = f.createEl("a", { text: "Start", href: "#" });
					a.addEventListener("click", (e) => {
						e.preventDefault();
						this.startSession();
					});
				});
				new Notice(frag, 8000);
			}
		}
	}

	saveSoon() {
		window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => void this.saveData(this.data), 600);
	}

	async saveNow() {
		window.clearTimeout(this.saveTimer);
		await this.saveData(this.data);
	}

	/** A setting changed in Settings. */
	settingChanged(key: string) {
		if (key === "statusBar") {
			if (this.settings.statusBar && !Platform.isMobile) this.makeStatus();
			else this.removeStatus();
		}
		this.updateStatus();
		for (const v of this.views()) v.refresh();
	}

	tagName(): string {
		return tagOf(this.settings.tag).slice(1);
	}

	/** Reads the Obsi apps' vocabulary and Cards.md. Only reads: never writes to them. */
	async loadObsi() {
		const files = this.app.vault.getFiles().filter((f) => SYNC_FILE.test(f.path));
		this.obsiFolder = files.length ? obsiRoot(files[0].path) : "";
		const cardsFile = this.app.vault.getAbstractFileByPath((this.obsiFolder || "Obsi") + "/Cards.md");
		if (!this.obsiFolder && cardsFile) this.obsiFolder = "Obsi";
		const texts = await Promise.all(files.map((f) => this.app.vault.cachedRead(f).catch(() => "")));
		const cards = cardsFile instanceof TFile ? parseCards(await this.app.vault.cachedRead(cardsFile)) : [];
		this.obsiAll = mergeItems(parseSync(texts), cards);
		this.updateStatus();
		this.settingTab.update();
		for (const v of this.views()) v.refresh();
	}

	private loadObsiSoon() {
		window.clearTimeout(this.obsiTimer);
		this.obsiTimer = window.setTimeout(() => void this.loadObsi(), 2000);
	}

	/** The Obsi items that Settings lets in. */
	obsiItems(): ObsiItem[] {
		const s = this.settings;
		if (s.obsiPerSession <= 0) return [];
		return this.obsiAll.filter((o) => (o.kind === "word" ? s.obsiWords : s.obsiCards) && (s.obsiKnown || !o.known));
	}

	private noteTopics(): Topic[] {
		return topicFiles(this.app, this.settings).map((f) => ({ id: f.path, title: f.basename, file: f, obsi: null }));
	}

	private obsiTopics(): Topic[] {
		return this.obsiItems().map((o) => ({ id: o.id, title: itemTitle(o), file: null, obsi: o }));
	}

	private queue(topics: Topic[]): QueueItem[] {
		return topics.map((t) => ({ path: t.id, card: this.data.cards[t.id] }));
	}

	counts(): { due: number; fresh: number; total: number } {
		const items = this.queue([...this.noteTopics(), ...this.obsiTopics()]);
		return { ...counts(items, Date.now()), total: items.length };
	}

	/** "in 3 days", "tomorrow", or "" when nothing is scheduled. */
	nextDueLabel(): string {
		const next = nextDue(this.queue([...this.noteTopics(), ...this.obsiTopics()]));
		if (!next) return "";
		const days = Math.ceil((next - Date.now()) / DAY);
		return days <= 0 ? "now" : days === 1 ? "tomorrow" : `in ${daysLabel(days)}`;
	}

	private kinds(t: Topic): PromptKind[] {
		if (t.obsi?.kind === "word") return WORD_KINDS;
		if (t.obsi?.kind === "quote") return QUOTE_KINDS;
		const on = KINDS.filter((k) => this.settings.kinds[k.id] !== false);
		const all = [...on, ...customKinds(this.settings.customPrompts)];
		// A card's front is a question or a term: "connect" needs a topic name, so it is left out.
		return t.obsi ? all.filter((k) => !k.text.includes("{other}")) : all;
	}

	private turnFor(t: Topic, notes: Topic[]): Turn {
		const card = this.data.cards[t.id];
		const others = notes.filter((n) => n.id !== t.id).map((n) => n.title);
		return { topic: t, prompt: pickPrompt(t.title, this.kinds(t), card?.recent ?? [], others) };
	}

	startSession() {
		const notes = this.noteTopics();
		const obsi = this.obsiTopics();
		const now = Date.now();
		const seed = Math.floor(now / DAY);
		const pick = (list: Topic[], n: number) => {
			const byId = new Map(list.map((t) => [t.id, t]));
			return pickSession(this.queue(list), now, n, seed).map((q) => byId.get(q.path)).filter((t): t is Topic => !!t);
		};
		const picks = [...pick(notes, this.settings.sessionSize), ...pick(obsi, this.settings.obsiPerSession)];
		if (!notes.length && !obsi.length) new Notice(`No topics yet. Add the tag #${this.tagName()} to a note.`);
		else if (!picks.length) new Notice(`Nothing to write now.${this.nextDueLabel() ? " Next topic: " + this.nextDueLabel() + "." : ""}`);
		void this.openView().then((v) => {
			if (picks.length) v.start(picks.map((t) => this.turnFor(t, notes)));
			else v.refresh();
		});
	}

	/** One turn for this note, due or not. */
	async writeAbout(file: TFile) {
		const notes = this.noteTopics();
		const v = await this.openView();
		v.start([this.turnFor({ id: file.path, title: file.basename, file, obsi: null }, notes)]);
	}

	private async toggle(file: TFile) {
		const added = await toggleTopic(this.app, file, this.settings.tag);
		// The tag may also be in the note's text, which only the note's own text can change.
		window.setTimeout(() => {
			const still = hasTag(this.app, file, this.settings.tag);
			if (added) new Notice(`"${file.basename}" is a topic now.`);
			else if (still) new Notice(`"${file.basename}" still has #${this.tagName()} in its text. Remove it there to stop.`);
			else new Notice(`"${file.basename}" is not a topic now. Its progress is kept.`);
			this.updateStatus();
		}, 300);
	}

	/** Schedules the topic after a grade. Returns the days until it is due. */
	grade(id: string, kind: string, g: Grade): number {
		const now = Date.now();
		const card = this.data.cards[id] ?? newCard(now);
		const next = review(card, g, now, this.settings.retention / 100, this.settings.maxDays);
		next.recent = remember(card.recent, kind);
		this.data.cards[id] = next;
		this.saveSoon();
		this.updateStatus();
		return Math.round((next.due - now) / DAY);
	}

	/** Saves the written answer where Settings says. Never throws: a problem shows as a notice. */
	async save(a: Answer) {
		try {
			await saveAnswer(this.app, this.settings, a);
		} catch (e) {
			new Notice("Could not save the answer: " + (e instanceof Error ? e.message : String(e)));
		}
	}

	private views(): SessionView[] {
		return this.app.workspace.getLeavesOfType(VIEW_TYPE).map((l) => l.view).filter((v): v is SessionView => v instanceof SessionView);
	}

	private async openView(): Promise<SessionView> {
		const ws = this.app.workspace;
		let leaf = ws.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) {
			// Open beside the note when one is open, else in a new tab.
			leaf = ws.getActiveViewOfType(MarkdownView) ? ws.getLeaf("tab") : ws.getLeaf(false);
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
		}
		await ws.revealLeaf(leaf);
		return leaf.view as SessionView;
	}

	openAiSetup() {
		new AiSetupModal(this).open();
	}

	useAi(t: AiTarget) {
		this.settings.ai = { ...this.settings.ai, ...t, on: true };
		void this.saveNow();
		this.settingTab.update();
	}

	forgetAi() {
		try {
			this.app.secretStorage.setSecret(this.settings.ai.keyName, "");
		} catch {
			// Nothing saved.
		}
		this.settings.ai = { ...this.settings.ai, on: false, app: "" };
		void this.saveNow();
		this.settingTab.update();
		new Notice("AI is off. Its key is removed from this device.");
	}

	private makeStatus() {
		if (this.statusEl) return;
		this.statusEl = this.addStatusBarItem();
		this.statusEl.addClass("mod-clickable", "sw-status");
		this.statusEl.addEventListener("click", () => this.startSession());
		this.updateStatus();
	}

	private removeStatus() {
		this.statusEl?.remove();
		this.statusEl = null;
	}

	private updateStatus() {
		if (!this.statusEl) return;
		const { due } = this.counts();
		this.statusEl.setText(due ? `${due} to write` : "");
		this.statusEl.toggle(due > 0);
		this.statusEl.setAttr("aria-label", "Start a writing session");
	}
}
