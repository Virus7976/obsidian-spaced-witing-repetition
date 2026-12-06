import { MarkdownView, Notice, Platform, Plugin, TFile, TFolder, type WorkspaceLeaf } from "obsidian";
import { Ai, type AiTarget } from "./ai";
import { AiSetupModal } from "./aiSetup";
import { counts, DAY, daysLabel, newCard, nextDue, orderAll, pickSession, review, type CardState, type Grade, type QueueItem } from "./fsrs";
import { fromAppCard, itemTitle, mergeItems, obsiRoot, ownSyncFile, parseCards, parseSync, reviewedWord, SYNC_FILE, type ObsiItem } from "./obsi";
import { customKinds, KINDS, pickPrompt, QUOTE_KINDS, remember, WORD_KINDS, type PromptKind } from "./prompts";
import { mergeData, type PluginData, type Settings } from "./settings";
import { SpacedWritingSettingTab } from "./settingsTab";
import { plural } from "./text";
import { hasAnyTag, inFolders, tagOf, toggleTopic, topicFiles } from "./vaultParts";
import { keysFor, keyText, WelcomeModal } from "./keys";
import { AddNoteModal } from "./addModal";
import { compareVersions, WhatsNewView, WHATS_NEW_VIEW } from "./whatsNew";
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
		this.registerView(WHATS_NEW_VIEW, (leaf) => new WhatsNewView(leaf, this));
		this.settingTab = new SpacedWritingSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
		this.addRibbonIcon("pen-line", "Open writing in the side bar", () => void this.openView());

		this.addCommand({ id: "start-session", name: "Start writing", callback: () => void this.startSession() });
		this.addCommand({
			id: "check-answer",
			name: "Check what I wrote",
			checkCallback: (checking) => {
				const v = this.views()[0];
				if (!v?.running) return false;
				if (!checking) void v.checkCurrent(this.app.workspace.getActiveFile());
				return true;
			},
		});
		this.addCommand({
			id: "heading-for-next",
			name: "Add a heading for the next one",
			editorCheckCallback: (checking, _editor, ctx) => {
				const v = this.views()[0];
				if (!v?.running || !(ctx instanceof MarkdownView)) return false;
				if (!checking) void v.headingForNext(ctx).then((ok) => ok || new Notice("Each one has a heading in this note."));
				return true;
			},
		});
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

		// Right-click a note: add it, or stop writing about it.
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (file instanceof TFolder && !file.isRoot()) {
					const added = this.settings.folders.includes(file.path);
					menu.addItem((i) =>
						i
							.setTitle(added ? "Stop writing about this folder" : "Write about the notes in this folder")
							.setIcon("pen-line")
							.onClick(() => void (added ? this.removeFolder(file.path) : this.addFolder(file.path))),
					);
					return;
				}
				// A note in an added folder: the folder decides, so there is nothing to change here.
				if (!(file instanceof TFile) || file.extension !== "md" || inFolders(file.path, this.settings.folders)) return;
				const on = hasAnyTag(this.app, file, this.settings.tags);
				menu.addItem((i) =>
					i
						.setTitle(on ? "Stop writing about this" : "Write about this later")
						.setIcon("pen-line")
						.onClick(() => void this.toggle(file)),
				);
			}),
		);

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
		const fresh = !this.data.welcomed;
		if (fresh) new WelcomeModal(this).open();
		this.whatsNewAfterUpdate(fresh);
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
						void this.startSession();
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
		// A new kind of list: build it again, when one is up.
		if (key === "show" && this.views().some((v) => v.hasList)) void this.restart();
		if (key === "obsiSync") this.takeAppSchedules();
		if (key === "statusBar") {
			if (this.settings.statusBar && !Platform.isMobile) this.makeStatus();
			else this.removeStatus();
		}
		this.updateStatus();
		for (const v of this.views()) v.refresh(key === "style");
	}

	tagName(): string {
		return tagOf(this.settings.tags[0] ?? "write").slice(1);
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
		this.syncFolders = [...new Set(files.map((f) => f.parent?.path ?? "").filter(Boolean))];
		this.takeAppSchedules();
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

	/** Starts today's list. When a list is up, it puts the next question into your note instead. */
	async startSession() {
		const open = this.views()[0];
		if (open?.running && this.settings.style === "simple") {
			await this.openView();
			return;
		}
		if (open?.running) {
			if (!(await open.writeNext())) new Notice("Every question is in your note. Check them in the side bar.");
			return;
		}
		const notes = this.noteTopics();
		const obsi = this.obsiTopics();
		const now = Date.now();
		const seed = Math.floor(now / DAY);
		const pick = (list: Topic[], n: number) => {
			const byId = new Map(list.map((t) => [t.id, t]));
			return pickSession(this.queue(list), now, n, seed).map((q) => byId.get(q.path)).filter((t): t is Topic => !!t);
		};
		// "Everything due" and "Everything": one list of notes and words together, the due ones first.
		const everything = () => {
			const all = [...notes, ...obsi];
			const byId = new Map(all.map((t) => [t.id, t]));
			return orderAll(this.queue(all), now, seed, this.settings.show === "all").map((q) => byId.get(q.path)).filter((t): t is Topic => !!t);
		};
		const picks = this.settings.show === "few" ? [...pick(notes, this.settings.sessionSize), ...pick(obsi, this.settings.obsiPerSession)] : everything();
		if (!notes.length && !obsi.length) new Notice(`No topics yet. Add the tag #${this.tagName()} to a note.`);
		else if (!picks.length) new Notice(`Nothing to write now.${this.nextDueLabel() ? " Next topic: " + this.nextDueLabel() + "." : ""}`);
		const v = await this.openView();
		if (picks.length) v.start(picks.map((t) => this.turnFor(t, notes)));
		else v.refresh();
	}

	/** Builds the list again from the start, keeping nothing that was graded. */
	private async restart() {
		for (const v of this.views()) v.clear();
		await this.startSession();
	}

	/** One turn for this note, due or not. */
	async writeAbout(file: TFile) {
		const notes = this.noteTopics();
		const v = await this.openView();
		v.start([this.turnFor({ id: file.path, title: file.basename, file, obsi: null }, notes)]);
	}

	/** The Sync folders of the Obsi apps in this vault, like "Obsi/ObsiRead/Sync". */
	private syncFolders: string[] = [];

	/**
	 * Uses the apps' schedule for a word when the apps reviewed it after this plugin did. So a word you
	 * practised in an app does not come up here too soon, and the other way round.
	 */
	private takeAppSchedules() {
		if (this.settings.obsiSync === "off") return;
		const now = Date.now();
		let changed = false;
		for (const o of this.obsiAll) {
			const theirs = fromAppCard(o.card, now);
			const mine = this.data.cards[o.id];
			if (!theirs || (mine && mine.last >= theirs.last)) continue;
			this.data.cards[o.id] = { ...theirs, recent: mine?.recent ?? [] };
			changed = true;
		}
		if (changed) this.saveSoon();
	}

	/** This device's name in the apps' sync files. Made once, kept on this device only. */
	private syncDevice(): string {
		const key = "spaced-writing-device";
		let id = this.app.loadLocalStorage(key) as string | null;
		if (!id) {
			id = "sw" + Math.random().toString(36).slice(2, 8);
			this.app.saveLocalStorage(key, id);
		}
		return id;
	}

	/**
	 * Tells the apps you checked a word: it goes into this plugin's own file in each app's Sync folder.
	 * The apps' own files are never changed. Each app reads it like a file from another device.
	 */
	private async tellApps(o: ObsiItem, s: CardState, right: boolean, now: number) {
		const word = reviewedWord(o, s, right, now);
		o.data = word;
		o.card = word.card as ObsiItem["card"];
		const device = this.syncDevice();
		for (const dir of this.syncFolders) {
			const path = `${dir}/vocabulary-${device}.json`;
			try {
				const f = this.app.vault.getAbstractFileByPath(path);
				if (f instanceof TFile) await this.app.vault.process(f, (old) => ownSyncFile(old, device, word, now));
				else await this.app.vault.create(path, ownSyncFile(null, device, word, now));
			} catch (e) {
				console.error("Spaced Writing: could not write", path, e);
			}
		}
	}

	/** Opens the search to pick a note or a folder to write about. */
	openAdd(foldersOnly = false) {
		new AddNoteModal(this, foldersOnly).open();
	}

	/** Every note in this folder becomes a topic. */
	async addFolder(path: string, tell = true) {
		if (!this.settings.folders.includes(path)) this.settings.folders.push(path);
		await this.saveNow();
		const n = topicFiles(this.app, this.settings).filter((f) => inFolders(f.path, [path])).length;
		if (tell) new Notice(`Writing about ${plural(n, "note")} in "${path}".`);
		this.foldersChanged(tell);
	}

	async removeFolder(path: string, tell = true) {
		this.settings.folders = this.settings.folders.filter((f) => f !== path);
		await this.saveNow();
		if (tell) new Notice(`Not writing about "${path}" now. Progress is kept.`);
		this.foldersChanged(tell);
	}

	/** Settings draws again only when the change came from outside it. */
	private foldersChanged(redrawSettings: boolean) {
		this.updateStatus();
		for (const v of this.views()) v.refresh();
		if (redrawSettings) this.settingTab.update();
	}

	/** Makes a note a topic. Nothing happens when it already is one. */
	async addTopic(file: TFile) {
		if (!hasAnyTag(this.app, file, this.settings.tags)) await this.toggle(file);
	}

	private async toggle(file: TFile) {
		const added = await toggleTopic(this.app, file, this.tagName());
		// The tag may also be in the note's text, which only the note's own text can change.
		window.setTimeout(() => {
			const still = hasAnyTag(this.app, file, this.settings.tags);
			if (added) new Notice(`"${file.basename}" is a topic now.`);
			else if (still) new Notice(`"${file.basename}" still has #${this.tagName()} in its text. Remove it there to stop.`);
			else new Notice(`"${file.basename}" is not a topic now. Its progress is kept.`);
			this.updateStatus();
			for (const v of this.views()) v.refresh();
		}, 300);
	}

	/** Schedules the topic after a grade. Returns the days until it is due. */
	grade(id: string, kind: string, g: Grade): number {
		const now = Date.now();
		const card = this.data.cards[id] ?? newCard(now);
		const next = review(card, g, now, this.settings.retention / 100, this.settings.maxDays);
		next.recent = remember(card.recent, kind);
		this.data.cards[id] = next;
		const word = this.obsiAll.find((o) => o.id === id);
		if (word?.data && this.settings.obsiSync === "both") void this.tellApps(word, next, g >= 3, now);
		this.saveSoon();
		this.updateStatus();
		return Math.round((next.due - now) / DAY);
	}

	/** Every question of the list is graded. */
	sessionDone() {
		this.updateStatus();
	}

	/** "Alt+Enter" for one of this plugin's commands, or "" when it has no key. */
	keyLabel(id: string): string {
		const k = keysFor(this.app, this.manifest.id, id)[0];
		return k ? keyText(k) : "";
	}

	async openWhatsNew(since = "") {
		const ws = this.app.workspace;
		const leaf = ws.getLeavesOfType(WHATS_NEW_VIEW)[0] ?? ws.getLeaf("tab");
		await leaf.setViewState({ type: WHATS_NEW_VIEW, active: true, state: { since } });
		await ws.revealLeaf(leaf);
	}

	private whatsNewAfterUpdate(fresh: boolean) {
		const now = this.manifest.version;
		const was = this.data.seenVersion;
		this.data.seenVersion = now;
		this.saveSoon();
		if (!fresh && was && was !== now && this.settings.showWhatsNew && compareVersions(now, was) > 0) void this.openWhatsNew(was);
	}

	private views(): SessionView[] {
		return this.app.workspace.getLeavesOfType(VIEW_TYPE).map((l) => l.view).filter((v): v is SessionView => v instanceof SessionView);
	}

	/** The side bar panel, opened in the right side bar when it is not open. */
	async openView(): Promise<SessionView> {
		const ws = this.app.workspace;
		let leaf: WorkspaceLeaf | null = ws.getLeavesOfType(VIEW_TYPE)[0] ?? null;
		if (!leaf) {
			leaf = ws.getRightLeaf(false) ?? ws.getLeaf("split");
			await leaf.setViewState({ type: VIEW_TYPE, active: false });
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
		this.statusEl.addEventListener("click", () => void this.startSession());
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
