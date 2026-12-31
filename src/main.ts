import { type Editor, type EditorChange, getAllTags, MarkdownView, moment, normalizePath, Notice, Platform, Plugin, requestUrl, TFile, TFolder, type WorkspaceLeaf } from "obsidian";
import { renameRecent } from "./recent";
import { NewTopicModal } from "./newTopicModal";
import { BUILT_IN, EMOJI_URL, parseEmojibase, type Emoji } from "./emoji";
import { EmojiModal } from "./emojiModal";
import { Ai, type AiTarget } from "./ai";
import { AiSetupModal } from "./aiSetup";
import { askKey, type Film, filmNoteLines, type FilmNow, filmOrder, filmQuotes, type Line, oneEach, pickAsk, pickFilm, readFilm } from "./films";
import { FilmPicker } from "./filmPicker";
import { answer, counts, DAY, dayEnd, daysLabel, nextDue, orderAll, pickSession, sharedCard, type CardState, type Grade, type QueueItem } from "./fsrs";
import { appCardId, editCardBack, fromAppCard, goodTexts, itemTitle, mergeItems, newlySeen, obsiRoot, parseCards, parseSync, removeFromCards, reviewedWord, SYNC_FILE, type AppCard, type ObsiItem } from "./obsi";
import { FUZZY_FILE, fuzzySince, fuzzyTimes, markWritten, mergeSyncTexts, OWN_APP_FOLDER, parsePicked, PICKED_FILE, putInSyncFile, REVIEW_FILE, stillFuzzy, topicsFile, TOPICS_FILE } from "./share";
import { customKinds, KINDS, pickPrompt, QUOTE_KINDS, remember, WORD_KINDS, type PromptKind } from "./prompts";
import { mergeData, PROVIDERS, type PluginData, type Settings } from "./settings";
import { SpacedWritingSettingTab } from "./settingsTab";
import { cut, EXAMPLE_NOTE, EXAMPLE_TOPIC, headingFits, topicName, exampleNote, fillTemplate, safeName, templateNote, hashId, imageEmbeds, plainText, plural, sectionUnder, splitHeadings } from "./text";
import { cueImage, ensureFolder, hasTag, hasTemplater, templateFolders, hasAnyTag, inFolders, isTopic, tagOf, toggleTopic, topicFiles } from "./vaultParts";
import { keysFor, keyText, WelcomeModal } from "./keys";
import { AddNoteModal } from "./addModal";
import { WordPrompt } from "./wordPrompt";
import { appendCard, appendQuote, findAdded, firstMeaning, joinMeaning, newWord, pointsTo, wordsIn } from "./cards";
import { ExplainPopup, fetchDictEntry, wordAt } from "./explainWord";
import { AI_TAG, readWordNote, wiktionaryUrl, wordFileName, wordNoteReference, wordNoteText, type WordCard } from "./wordNotes";
import { HOVER_SOURCE } from "./links";
import { WordNotesModal, type WordNotePlan } from "./wordNotesModal";
import { putHeading, safeCursor, TopicPicker, topicHeading, topicLinkFor, type PickMode } from "./topicPicker";
import { dueText } from "./when";
import { listenForFind } from "./findProvider";
import { highlightBlockId, inlinePlacement, quoteCitation } from "./cite";
import { quoteAt, quoteCard, type FoundQuote } from "./quoteAt";
import { checkKey, colorByParagraph, colorRemovals, markQuotes, paragraphAt, paragraphDone, sectionAt, ownWords, splitParas, usesIn, worstPerWord } from "./wordCheck";
import { EditorView } from "@codemirror/view";
import { JumpLog } from "./jumpLog";
import { oneAtATime } from "./serial";
import type { WordCheck } from "./ai";
import { addDay, dayKey, parseWordInfo, shownSynonyms, suggestIndex, WORD_INFO_V, type WordInfo } from "./words";
import { suggestExtension } from "./suggest";
import { WordsModal } from "./wordsModal";
import { compareVersions, WhatsNewView, WHATS_NEW_VIEW } from "./whatsNew";
import { focusLost } from "./focusBack";
import { kindLabel, SessionView, topicSource, VIEW_TYPE, type Topic, type Turn } from "./view";

/** Saved Check my words results: the newest paragraphs kept, and when a notice says they take much room. */
const MAX_CHECKS = 2000;
/** Words in one AI check. A section with more is sent in groups. */
const WORDS_PER_CHECK = 12;
const CHECKS_WARN_BYTES = 1024 * 1024;

/** A thing before a grade. */
export interface GradeBefore {
	card: CardState | undefined;
	wroteAt: number | undefined;
}

export default class SpacedWritingPlugin extends Plugin {
	data!: PluginData;
	ai!: Ai;
	private saveTimer = 0;
	private statusEl: HTMLElement | null = null;
	private settingTab!: SpacedWritingSettingTab;
	private obsiTimer = 0;
	private jumpLog: JumpLog | null = null;
	private autoTimer = 0;
	private savedTimer = 0;
	/** The paragraph whose saved check the side bar shows now. */
	private shownCheck = "";
	/** The paragraph Alt+K checked last, and its topic: it closes when the cursor leaves. */
	/** The topic Alt+K opened, and the line of the heading it is under (-1: none). */
	private liveCheck: { key: string; id: string; head: number } | null = null;
	private unloaded = false;
	/** Paragraphs Check my words looked at by itself, so none is sent twice. */
	private autoDone = new Set<string>();
	/** Your words by the words in their meanings and their synonyms, for word suggestions. */
	wordIndex = new Map<string, string[]>();
	private topicsTimer = 0;
	/** Schedules of notes from the apps' topics files, by note path. */
	private topicCards = new Map<string, AppCard>();
	/** Topics you tapped Fuzzy on in an app's quick look, with when: they go first in the next list. */
	private topicFuzzy = new Map<string, number>();
	/** Every word, card and quote from the Obsi apps, before Settings filters them. Empty when there are none. */
	obsiAll: ObsiItem[] = [];
	/** Where the Obsi apps keep their notes, like "Obsi". "" when no Obsi app writes to this vault. */
	obsiFolder = "";
	/** The last sync file texts that could be read, by path: a file a phone sync is writing is read from here. */
	private keptSync = new Map<string, string>();
	/** Done when the Obsi files were read the first time: a list made before would have no words in it. */
	private obsiFirstDone: () => void = () => {};
	private obsiFirst = new Promise<void>((done) => (this.obsiFirstDone = done));

	/** The same object as data.settings. */
	settings!: Settings;

	async onload() {
		this.data = mergeData(await this.loadData());
		this.settings = this.data.settings;
		// Before 0.10 the days were not kept: take them from when each thing was last checked.
		if (!this.data.days.length)
			this.data.days = [
				...new Set(
					Object.values(this.data.cards)
						.map((c) => c.lastAt)
						.filter((t) => t > 0)
						.map(dayKey),
				),
			]
				.sort()
				.slice(-400);
		this.ai = new Ai(
			this.app,
			() => this.data,
			() => this.saveSoon(),
		);

		this.registerView(VIEW_TYPE, (leaf) => new SessionView(leaf, this));
		// Links on word cards show Obsidian's page preview, with Ctrl or Cmd held, as links in a note do.
		this.registerHoverLinkSource(HOVER_SOURCE, { display: "Spaced Writing", defaultMod: true });
		this.registerView(WHATS_NEW_VIEW, (leaf) => new WhatsNewView(leaf, this));
		this.settingTab = new SpacedWritingSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
		this.addRibbonIcon("pen-line", "Open writing in the side bar", () => void this.openView());
		// Your topics in the Clips plugin's Find and cite. Nothing runs until its picker opens.
		this.registerEvent(listenForFind(this));

		this.addCommand({ id: "start-session", name: "Start writing", icon: "pen-line", callback: () => void this.startSession() });
		this.addCommand({
			id: "check-answer",
			name: "Check what I wrote",
			icon: "check-check",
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
			icon: "heading",
			editorCheckCallback: (checking, _editor, ctx) => {
				const v = this.views()[0];
				if (!v?.running || !(ctx instanceof MarkdownView)) return false;
				if (!checking) void v.headingForNext(ctx).then((ok) => ok || new Notice("Each one has a heading in this note."));
				return true;
			},
		});
		this.addCommand({
			id: "heading-for-film",
			name: "Write about the film in the list",
			icon: "clapperboard",
			checkCallback: (checking) => {
				const v = this.views()[0];
				if (!v?.hasList || !this.filmNow()) return false;
				if (!checking) void v.writeFilm();
				return true;
			},
		});
		// The film box's two small buttons, as commands.
		this.addCommand({
			id: "another-film-question",
			name: "Another question about the film",
			icon: "message-circle-question",
			checkCallback: (checking) => {
				if (!this.views()[0]?.hasList || !this.filmNow()) return false;
				if (!checking) void this.nextAsk();
				return true;
			},
		});
		this.addCommand({
			id: "another-film",
			name: "Another film to write about",
			icon: "shuffle",
			checkCallback: (checking) => {
				if (!this.views()[0]?.hasList || !this.filmNow()) return false;
				if (!checking) void this.nextFilm(true);
				return true;
			},
		});
		this.addCommand({
			id: "choose-film",
			name: "Choose a film to write about",
			icon: "film",
			checkCallback: (checking) => {
				if (!this.settings.filmPrompt) return false;
				if (!checking) this.chooseFilm();
				return true;
			},
		});
		this.addCommand({
			id: "insert-topic-heading",
			name: "Insert a topic heading",
			icon: "link",
			callback: () => this.insertTopicHeading(),
		});
		this.addCommand({ id: "add-word", name: "Add a word", icon: "book-plus", callback: () => new WordPrompt(this).open() });
		// The side bar's buttons, as commands too: with only a keyboard, a button at the end of a list is far away.
		this.addCommand({ id: "new-topic-note", name: "New topic note", icon: "file-plus", callback: () => this.openNewTopic() });
		this.addCommand({ id: "add-note-or-folder", name: "Add a note or folder to write about", icon: "folder-plus", callback: () => this.openAdd() });
		this.addCommand({ id: "new-list", name: "Start a new list", icon: "list-restart", callback: () => void this.startSession(true) });
		// The paragraph at the cursor (or what you picked): AI says if each saved word in it is used right.
		this.addCommand({ id: "check-words", name: "Check my words with AI", icon: "spell-check", editorCallback: (editor) => void this.checkWords(editor) });
		this.addCommand({ id: "explain-word", name: "Explain this word", icon: "book-open-text", callback: () => this.explainWord() });
		this.addCommand({ id: "make-word-notes", name: "Make word notes for my words", icon: "notebook-pen", callback: () => void this.openWordNotes() });
		// Where the mouse is, for Explain the word.
		this.registerDomEvent(activeDocument, "mousemove", (e) => (this.mouse = { x: e.clientX, y: e.clientY }), { passive: true });
		this.addCommand({ id: "open-words", name: "Open my words", icon: "book-a", callback: () => new WordsModal(this).open() });
		// A clip from Clips, a film quote from Reel, or a highlight an Obsi app wrote: review it like a quote.
		this.addCommand({
			id: "review-quote-at-cursor",
			name: "Review the quote at the cursor",
			icon: "quote",
			editorCheckCallback: (checking, editor, ctx) => {
				const q = this.quoteAtCursor(editor, ctx.file);
				if (!q) return false;
				if (!checking) void this.reviewQuote(q);
				return true;
			},
		});
		// While you write: your saved words that could go where the word you typed is. Tab puts one in.
		this.registerEditorExtension(suggestExtension(this));
		// Records what happened when a note jumps to its top by itself: .obsidian/plugins/spaced-writing/jump-log.json.
		this.jumpLog = new JumpLog(this);
		this.jumpLog.set(this.settings.jumpLog);
		// Check my words by itself: when you leave a paragraph with a saved word in it.
		this.registerEvent(
			this.app.workspace.on("editor-change", (editor, info) => {
				if (!this.settings.ai.autoWords || !this.ai.usable()) return;
				// Only the note you type in. The same note open in another tab changes too.
				if (editor !== this.app.workspace.activeEditor?.editor) return;
				window.clearTimeout(this.autoTimer);
				this.autoTimer = window.setTimeout(() => {
					const path = info.file?.path ?? "";
					if (path === this.cardsPath() || (this.obsiFolder && path.startsWith(this.obsiFolder + "/"))) return;
					const text = paragraphDone(editor);
					if (!text || this.autoDone.has(text) || this.data.checked[checkKey(text)]) return;
					this.autoDone.add(text);
					void this.checkText(text, true, editor);
				}, 1500);
			}),
		);
		// Go back to a paragraph you checked: its results show in the side bar again, with no new AI call.
		this.registerEditorExtension(
			EditorView.updateListener.of((u) => {
				if (!u.selectionSet && !u.focusChanged) return;
				window.clearTimeout(this.savedTimer);
				this.savedTimer = window.setTimeout(() => void this.showSavedAt(), 400);
			}),
		);
		// Right-click a few selected words: add them as a word, filled in.
		this.registerEvent(
			this.app.workspace.on("editor-menu", (menu, editor, info) => {
				// On a quote from Clips, Reel or an Obsi app: review it here.
				const quote = this.quoteAtCursor(editor, info.file);
				if (quote)
					menu.addItem((i) =>
						i
							.setTitle("Review this quote")
							.setIcon("quote")
							.onClick(() => void this.reviewQuote(quote)),
					);
				// Take off the colors of Check my words: in the text you selected, else in the whole note.
				if (this.colorEdits(editor).length)
					menu.addItem((i) =>
						i
							.setTitle(editor.somethingSelected() ? "Remove check colors here" : "Remove check colors in this note")
							.setIcon("eraser")
							.onClick(() => this.removeColors(editor)),
					);
				const text = editor.getSelection().trim();
				// The word at the cursor: the dictionary and AI note, also on a phone, where there is no mouse.
				if (!text.includes(" ") && wordAt(editor.getLine(editor.getCursor().line), editor.getCursor().ch))
					menu.addItem((i) =>
						i
							.setTitle("Explain this word")
							.setIcon("book-open-text")
							.onClick(() => this.explainWord(true)),
					);
				if (!text || text.split(/\s+/).length > 3) return;
				menu.addItem((i) =>
					i
						.setTitle("Add as a word")
						.setIcon("book-plus")
						.onClick(() => new WordPrompt(this, text).open()),
				);
			}),
		);
		this.addCommand({
			id: "remove-check-colors",
			name: "Remove check colors",
			icon: "eraser",
			editorCheckCallback: (checking, editor) => {
				if (!this.colorEdits(editor).length) return false;
				if (!checking) this.removeColors(editor);
				return true;
			},
		});
		this.addCommand({
			id: "write-about-note",
			name: "Write about this note",
			icon: "pen-line",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) void this.writeAbout(file);
				return true;
			},
		});
		this.addCommand({
			id: "pick-emoji",
			name: "Pick an emoji for this note",
			icon: "smile-plus",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) this.openEmojiPicker(file);
				return true;
			},
		});
		this.addCommand({
			id: "toggle-topic",
			name: "Add or remove this note as a topic",
			icon: "tag",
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
				// Add a note or folder remembers folders: follow a renamed one, or it is never offered first again.
				if (f instanceof TFolder) {
					const next = renameRecent(this.settings.addRecent, old, f.path);
					if (next.join("\n") !== this.settings.addRecent.join("\n")) {
						this.settings.addRecent = next;
						this.saveSoon();
					}
					return;
				}
				if (!(f instanceof TFile)) return;
				// The note's own schedule, and one for each of its headings ("path#heading").
				let moved = false;
				for (const k of Object.keys(this.data.cards)) {
					if (k !== old && !k.startsWith(old + "#")) continue;
					this.data.cards[f.path + k.slice(old.length)] = this.data.cards[k];
					delete this.data.cards[k];
					moved = true;
				}
				if (this.data.film?.path === old) {
					this.data.film.path = f.path;
					moved = true;
				}
				if (this.data.film?.note === old) {
					this.data.film.note = f.path;
					moved = true;
				}
				if (moved) this.saveSoon();
				this.syncTopicsSoon();
			}),
		);
		this.registerEvent(
			this.app.vault.on("delete", (f) => {
				if (!(f instanceof TFile)) return;
				for (const v of this.views()) v.fileGone(f);
				const gone = Object.keys(this.data.cards).filter((k) => k === f.path || k.startsWith(f.path + "#"));
				for (const k of gone) delete this.data.cards[k];
				if (gone.length) this.saveSoon();
				if (f.extension === "md") this.syncTopicsSoon();
			}),
		);
		this.registerEvent(this.app.metadataCache.on("resolved", () => {
				this.updateStatus();
				// The list can come up before Obsidian has read the notes: then no film was found. Look once more.
				if (!this.filmsLooked && this.views()[0]?.hasList) {
					this.filmsLooked = true;
					if (!this.filmIsToday()) void this.nextFilm();
				}
			}));
		// The Obsi apps' files change when a phone syncs. Read them again a moment after.
		const obsiChange = (path: string) => {
			if (this.isOwnFile(path)) return;
			if ([SYNC_FILE, TOPICS_FILE, REVIEW_FILE, PICKED_FILE, FUZZY_FILE].some((r) => r.test(path)) || (this.obsiFolder && path === this.obsiFolder + "/Cards.md")) this.loadObsiSoon();
			else if (this.obsiAll.some((o) => o.file === path) || this.isCardNote(path)) this.loadObsiSoon();
		};
		this.registerEvent(
			this.app.vault.on("modify", (f) => {
				obsiChange(f.path);
				if (f instanceof TFile && isTopic(this.app, this.settings, f)) this.syncTopicsSoon(15000);
			}),
		);
		this.registerEvent(this.app.vault.on("create", (f) => obsiChange(f.path)));
		this.registerEvent(this.app.vault.on("delete", (f) => obsiChange(f.path)));
		this.registerEvent(this.app.secretStorage.on("changed", () => this.settingTab.update()));
		this.registerInterval(window.setInterval(() => this.updateStatus(), 10 * 60 * 1000));

		this.app.workspace.onLayoutReady(() => void this.ready());
	}

	onunload() {
		this.unloaded = true;
		ExplainPopup.closeOpen();
		window.clearTimeout(this.autoTimer);
		window.clearTimeout(this.saveTimer);
		window.clearTimeout(this.obsiTimer);
		window.clearTimeout(this.topicsTimer);
		window.clearTimeout(this.savedTimer);
		this.obsiFirstDone();
		void this.saveData(this.data);
	}

	private async ready() {
		await this.loadObsi();
		this.obsiFirstDone();
		void this.tagAiNotes();
		this.syncTopicsSoon();
		this.warnChecksSize();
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
		// A new heavy AI service: its own address and a model it has. Tested again before use.
		if (key === "deep.provider") {
			const p = PROVIDERS[this.settings.deep.provider];
			this.settings.deep = { ...this.settings.deep, baseUrl: p.url || this.settings.deep.baseUrl, model: p.model, app: p.name, on: false };
			void this.saveNow();
			this.settingTab.update();
		}
		if (key === "deep.model" || key === "deep.keyName" || key === "deep.baseUrl") {
			this.settings.deep.on = false;
			void this.saveNow();
		}
		// A new kind of list: build it again, when one is up.
		if ((key === "show" || key.startsWith("shows.")) && this.views().some((v) => v.hasList)) void this.restart();
		if (key === "obsiSync") {
			this.takeAppSchedules();
			this.syncTopicsSoon();
		}
		if (key === "wordDetails") void this.fetchDetails();
		if (key === "filmPrompt" && this.settings.filmPrompt && !this.filmIsToday()) void this.nextFilm();
		if (key === "textSize") for (const v of this.views()) v.applySize();
		if (key === "jumpLog") this.jumpLog?.set(this.settings.jumpLog);
		if (key === "statusBar") {
			if (this.settings.statusBar && !Platform.isMobile) this.makeStatus();
			else this.removeStatus();
		}
		this.updateStatus();
		for (const v of this.views()) v.refresh(key === "style" || key === "noteName" || key === "filmPrompt");
	}

	tagName(): string {
		return tagOf(this.settings.tags[0] ?? "write").slice(1);
	}

	/**
	 * Reads the Obsi apps' files: the vocabulary, Cards.md, the highlights picked to memorize, their
	 * schedules, and the topics files. Only reads: never writes to them.
	 */
	loadObsi(): Promise<void> {
		return this.obsiLoad();
	}

	/** One read at a time: a read that starts while another runs could end last, with older files. */
	private obsiLoad = oneAtATime(async () => {
		try {
			await this.readObsi();
		} catch (e) {
			console.error("Spaced Writing: could not read the Obsi files", e);
			new Notice(`Spaced Writing could not read the Obsi files: ${e instanceof Error ? e.message : String(e)}`);
		}
	});

	private async readObsi() {
		if (this.unloaded) return;
		const all = this.app.vault.getFiles();
		const any = all.find((f) => [SYNC_FILE, TOPICS_FILE, REVIEW_FILE, PICKED_FILE, FUZZY_FILE].some((r) => r.test(f.path)));
		this.obsiFolder = any ? obsiRoot(any.path) : this.app.vault.getAbstractFileByPath("Obsi") instanceof TFolder ? "Obsi" : "";
		const root = this.obsiFolder;
		const under = (r: RegExp) => (root ? all.filter((f) => f.path.startsWith(root + "/") && r.test(f.path)) : []);
		const read = (files: TFile[]) => Promise.all(files.map((f) => this.app.vault.cachedRead(f).catch(() => "")));
		const files = under(SYNC_FILE);
		// A file a phone sync is writing now cannot be read: its last good copy is used, so its words stay.
		const texts = goodTexts(this.keptSync, (await read(files)).map((text, i) => ({ path: files[i].path, text })));
		const cardsFile = this.app.vault.getAbstractFileByPath((root || "Obsi") + "/Cards.md");
		const cards = cardsFile instanceof TFile ? parseCards(await this.app.vault.cachedRead(cardsFile).catch(() => "")) : [];
		// Card notes: one card a note, anywhere in the vault, with categories: [[Cards]] (or the tag #card).
		for (const f of this.cardNotes()) {
			for (const o of parseCards(await this.app.vault.cachedRead(f).catch(() => ""))) if (!cards.some((c) => c.id === o.id)) cards.push({ ...o, file: f.path });
		}
		// Highlights, per app: Obsi/<App>/Review/picked-*.json, and their schedules in Obsi/<App>/Sync/review-*.json.
		const appOf = (f: TFile) => f.path.split("/").slice(-3)[0];
		const highlights: ObsiItem[] = [];
		const picked = under(PICKED_FILE);
		const reviews = under(REVIEW_FILE);
		for (const app of [...new Set(picked.map(appOf))]) {
			const items = parsePicked(await read(picked.filter((f) => appOf(f) === app)), app);
			const sched = mergeSyncTexts(await read(reviews.filter((f) => appOf(f) === app)));
			for (const h of items) h.card = (sched.get(h.hid ?? "")?.data as AppCard | undefined) ?? undefined;
			highlights.push(...items);
		}
		// Topics graded in the apps: Obsi/*/Sync/topics-*.json. Per note, the newest wins.
		this.topicCards.clear();
		this.topicFuzzy = fuzzyTimes(await read(under(FUZZY_FILE)));
		for (const [id, e] of mergeSyncTexts(await read(under(TOPICS_FILE)))) {
			const card = (e.data as { card?: AppCard | null } | null)?.card;
			if (card && typeof card === "object") this.topicCards.set(id, card);
		}
		this.obsiAll = [...mergeItems(parseSync(texts), cards), ...highlights];
		this.newWordNotes();
		for (const o of this.obsiAll) this.knownMeaning(o);
		this.buildWordIndex();
		void this.fetchDetails();
		this.syncFolders = [...new Set(files.map((f) => f.parent?.path ?? "").filter(Boolean))];
		this.takeAppSchedules();
		this.updateStatus();
		this.settingTab.update();
		this.showAdded();
		// Card notes changed: the apps get them too.
		this.syncTopicsSoon();
		for (const v of this.views()) v.refresh();
	}

	/** What you added with New card or Add a word, until the files are read again. */
	private added: string[] = [];

	/**
	 * A thing you just added joins the list that is up now, at the end, so you see it at once. With no
	 * list up, it is in the next one (it is new, so it comes in like any new thing).
	 */
	private showAdded() {
		if (!this.added.length) return;
		const found = findAdded(this.obsiAll, this.added);
		this.added = [];
		const notes = this.noteTopics();
		const turns = found.map((o) => this.turnFor({ id: o.id, title: itemTitle(o), file: null, obsi: o }, notes));
		for (const v of this.views()) if (v.hasList) v.addTurns(turns);
	}

	private loadObsiSoon() {
		window.clearTimeout(this.obsiTimer);
		this.obsiTimer = window.setTimeout(() => void this.loadObsi(), 2000);
	}

	/** The Obsi items that Settings lets in. */
	obsiItems(): ObsiItem[] {
		const s = this.settings;
		if (s.obsiPerSession <= 0) return [];
		return this.obsiAll.filter((o) => o.kind !== "card" && s.shows[o.kind] !== false && (s.obsiKnown || !this.isKnown(o)));
	}

	/** Marked Known in the apps, or "I know it" here. */
	isKnown(o: ObsiItem): boolean {
		return o.known || !!this.data.known[o.id];
	}

	/** Topic notes that Settings lets in: ideas, and notes that start with a picture. */
	/** The topic the mouse is on in the side bar, for Insert topic heading. */
	hoverTopic: Topic | null = null;

	/**
	 * Puts "## [[note#part|part]]" at the cursor: the topic the mouse is on in the side bar, else one you
	 * pick. The link says the topic for sure, so Check my words never guesses it.
	 */
	insertTopicHeading() {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView) ?? this.app.workspace.getMostRecentLeaf()?.view;
		if (!(view instanceof MarkdownView)) {
			new Notice("Open the note you write in first.");
			return;
		}
		const put = (t: Topic, mode: PickMode = "heading") => {
			const editor = view.editor;
			const from = view.file?.path ?? "";
			// Ctrl+Enter: the note itself, at its part, or the highlight where it was made.
			if (mode === "open") {
				if (t.file) void this.app.workspace.openLinkText(t.part ? `${t.file.path}#${t.part}` : t.file.path, from, "tab");
				else if (t.obsi && this.highlightNote(t.obsi)) void this.openHighlight(t.obsi);
				else new Notice("This one has no note to open.");
				return;
			}
			// Shift+Enter: a link inside your sentence, after the words you selected, never over them.
			if (mode === "link" && t.file) {
				const at = safeCursor(editor);
				const line = editor.getLine(at.line);
				const link = inlinePlacement(topicLinkFor(t, this.app, from), line.slice(0, at.ch), line.slice(at.ch), at.moved);
				editor.replaceRange(link.text, at);
				editor.setCursor(editor.offsetToPos(editor.posToOffset(at) + link.text.length));
				this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
				editor.focus();
				return;
			}
			// A quote or highlight goes in as a citation: its first words as the heading, the quote, and its source,
			// linked to the highlight in its note. Then you write under it.
			const o = t.obsi;
			const head = o && (o.kind === "highlight" || o.kind === "quote") ? this.citation(o, view.file?.path ?? "") + "\n" : topicHeading(t, 2, this.app, view.file?.path ?? "");
			putHeading(editor, head);
			this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
			editor.focus();
		};
		const hovered = this.hoverTopic;
		if (hovered) return put(hovered);
		const end = dayEnd(Date.now());
		new TopicPicker(this.app, this.allTopics(), put, (t) => `${topicSource(t)} · ${dueText(this.data.cards[t.id], end)}`).open();
	}

	/** The side bar list first, in its order. Then every other topic. */
	allTopics(): Topic[] {
		const list = this.views()[0]?.listTopics() ?? [];
		const have = new Set(list.map((t) => t.id));
		return [...list, ...this.noteTopics().filter((t) => !have.has(t.id))];
	}

	private noteTopics(): Topic[] {
		const { idea, picture } = this.settings.shows;
		return topicFiles(this.app, this.settings)
			.filter((f) => (idea && picture) || (cueImage(this.app, f) ? picture : idea))
			.flatMap((f) => this.topicsOf(f));
	}

	/** A note's topics: one for each heading when it has two or more (Settings → Topics), else the whole note. */
	topicsOf(f: TFile): Topic[] {
		// The example note is about the heart: its rows say so, with an example mark, not the file name.
		const example = f.basename === EXAMPLE_NOTE;
		// A short name, not the file name: the note's one top heading, or the file name made plain.
		const name = example ? EXAMPLE_TOPIC : topicName(f.basename, this.app.metadataCache.getFileCache(f)?.headings ?? []);
		const whole: Topic = { id: f.path, title: name, file: f, obsi: null, ...(example ? { example } : {}) };
		if (!this.settings.splitHeadings) return [whole];
		const cache = this.app.metadataCache.getFileCache(f);
		const heads = (cache?.headings ?? []).map((h) => ({ heading: h.heading, level: h.level, line: h.position.start.line }));
		const text = (cache?.sections ?? []).filter((s) => s.type !== "heading" && s.type !== "yaml").map((s) => s.position.start.line);
		const parts = splitHeadings(heads, text);
		// A note with parts splits, even when a picture is at the top. Each part shows its own pictures.
		if (!parts.length) return [whole];
		return parts.map((h) => ({ id: `${f.path}#${h}`, title: `${name}: ${h}`, file: f, obsi: null, part: h, ...(example ? { example } : {}) }));
	}

	/** The id the apps know a thing by: "vocab:<word>" for a word, the highlight's own id, or the note path. */
	sharedId(t: Topic): string {
		const o = t.obsi;
		if (o?.kind === "highlight" && o.hid) return o.hid;
		if (o?.data) return appCardId(o);
		return t.id;
	}

	private obsiTopics(): Topic[] {
		return this.obsiItems().map((o) => ({ id: o.id, title: itemTitle(o), file: null, obsi: o }));
	}

	private queue(topics: Topic[]): QueueItem[] {
		return topics.map((t) => ({ path: t.id, card: this.data.cards[t.id] }));
	}

	counts(): { due: number; fresh: number; total: number } {
		const items = this.queue([...this.noteTopics(), ...this.obsiTopics()]);
		return { ...counts(items, dayEnd(Date.now())), total: items.length };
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
		if (t.obsi?.kind === "quote" || t.obsi?.kind === "highlight") return QUOTE_KINDS;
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

	/** The film at the top of the list, and its note. Null when it is turned off, or the note is gone. */
	filmNow(): { film: FilmNow; file: TFile } | null {
		const film = this.data.film;
		if (!film || !this.settings.filmPrompt) return null;
		const file = this.app.vault.getAbstractFileByPath(film.path);
		return file instanceof TFile ? { film, file } : null;
	}

	/** Looked for a film once more after Obsidian read every note. */
	private filmsLooked = false;

	private filmIsToday(): boolean {
		const now = this.filmNow();
		return !!now && dayEnd(now.film.at) === dayEnd(Date.now());
	}

	/** Every film and series you watched, from the notes of Reel and ObsiTube. any: also the ones not marked as watched. */
	private watchedFilms(any = false): Film[] {
		const out: { film: Film; tube: boolean }[] = [];
		for (const f of this.app.vault.getMarkdownFiles()) {
			const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
			const film = readFilm(fm, f.path, any);
			if (film) out.push({ film, tube: fm?.type === "obsitube-movie" });
		}
		return oneEach(out);
	}

	/** Puts another film at the top. `passed`: you did not want the one that is up. */
	async nextFilm(passed = false) {
		if (!this.settings.filmPrompt) return;
		const old = this.data.film;
		// The film you picked yourself waits for you, also on a new list.
		if (!passed && old?.chosen && this.filmNow()) return;
		if (passed && old && !old.note) this.data.films[old.id] = { ...this.data.films[old.id], passed: Date.now() };
		await this.showFilm(pickFilm(this.watchedFilms(), this.data.films, old?.id));
	}

	/** Pick a film from a list, the one you watched last first. */
	chooseFilm() {
		const films = filmOrder(this.watchedFilms(true));
		if (!films.length) {
			new Notice("No films found. They come from the Reel plugin and the ObsiTube app.");
			return;
		}
		new FilmPicker(this.app, films, (f) => {
			void (async () => {
				await this.showFilm(f, true);
				// Not in the list yet: make the list, so you see the film.
				if (this.views()[0]?.hasList) await this.openView();
				else await this.startSession();
			})();
		}).open();
	}

	/** Another question about the film that is up. */
	async nextAsk() {
		const now = this.filmNow();
		const film = now && readFilm(this.app.metadataCache.getFileCache(now.file)?.frontmatter, now.file.path, true);
		if (film) await this.showFilm(film, now.film.chosen);
	}

	/** Puts this film at the top, with a question it did not have yet. */
	private async showFilm(film: Film | null, chosen = false) {
		if (film) {
			const old = this.data.film?.id === film.id ? this.data.film : null;
			const asked = old?.asked ?? [];
			const a = pickAsk(film, await this.linesOf(film), asked);
			this.data.film = {
				id: film.id,
				path: film.path,
				title: film.title,
				...a,
				// Only the last ones: enough for every question of a film.
				asked: [...asked, askKey(a)].slice(-60),
				at: Date.now(),
				...(chosen ? { chosen } : {}),
			};
		} else this.data.film = null;
		this.saveSoon();
		for (const v of this.views()) v.redraw();
	}

	/** Lines of this film: the ones you highlighted with ObsiTube, and the ones in your reviews in Reel. */
	private async linesOf(film: Film): Promise<{ quotes: Line[]; own: Line[] }> {
		const note = this.app.vault.getAbstractFileByPath(film.path);
		const lines = note instanceof TFile ? filmNoteLines(await this.app.vault.cachedRead(note), film.characters) : { quotes: [], own: [] };
		if (!film.tmdb || !film.id.startsWith("film:")) return lines;
		for (const f of this.app.vault.getMarkdownFiles()) {
			const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
			if (fm?.type === "obsitube-movie" && Number(fm.tmdb_id) === film.tmdb) lines.quotes.push(...filmQuotes(await this.app.vault.cachedRead(f)).map((text) => ({ text })));
		}
		return lines;
	}

	/** The film's poster in the vault, as a src. A poster on the web is never loaded. */
	filmPoster(file: TFile): string | null {
		const poster = readFilm(this.app.metadataCache.getFileCache(file)?.frontmatter, file.path, true)?.poster;
		const pic = poster ? this.app.vault.getAbstractFileByPath(poster) : null;
		return pic instanceof TFile ? this.app.vault.getResourcePath(pic) : null;
	}

	/** The film's heading is in this note now. */
	wroteFilm(note: string) {
		const film = this.data.film;
		if (!film) return;
		film.note = note;
		delete film.chosen;
		this.data.films[film.id] = { wrote: Date.now() };
		this.saveSoon();
	}

	/** Starts today's list. When a list is up, it puts the next question into your note instead. */
	/** New: a fresh list now, even when one is up. Words you just used wrong or almost right go first. */
	/** Quiet: builds the list in the side bar that is already open, with no notice and without showing the side bar. */
	async startSession(fresh = false, quiet = false) {
		const back = this.notePlace();
		try {
			await this.buildSession(fresh, quiet);
			// One film a list: a new list has a new film. The same list, or Obsidian opened again today, keeps it.
			if (this.views()[0]?.hasList && (fresh || !this.filmIsToday())) await this.nextFilm();
		} finally {
			back();
		}
	}

	/**
	 * Your place in the note you write in. The function it gives back puts it back, if the note jumped to its
	 * top meanwhile (some setups do, when a list is made). Only a jump to the top is undone, and only when
	 * the text did not change.
	 */
	private notePlace(): () => void {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView) ?? this.app.workspace.getMostRecentLeaf()?.view;
		if (!(view instanceof MarkdownView) || view.getMode() !== "source") return () => {};
		const editor = view.editor;
		const text = editor.getValue();
		const sels = editor.listSelections();
		const head = editor.posToOffset(editor.getCursor("head"));
		const scroll = editor.getScrollInfo().top;
		const fm = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/.exec(text);
		const top = fm ? fm[0].length : 0;
		const fix = () => {
			if (view.editor !== editor || editor.getValue() !== text) return;
			const now = editor.posToOffset(editor.getCursor("head"));
			if (now <= top && head > top) editor.setSelections(sels);
			if (scroll > 50 && editor.getScrollInfo().top < 5) editor.scrollTo(null, scroll);
		};
		return () => {
			fix();
			for (const ms of [100, 400, 1000]) window.setTimeout(fix, ms);
		};
	}

	private async buildSession(fresh: boolean, quiet: boolean) {
		// The side bar can ask for a list before the words are read: it would have no words, and a Words
		// filter would be dropped. Wait for the first read.
		await this.obsiFirst;
		if (this.unloaded) return;
		const open = this.views()[0];
		// Words you just used wrong, then topics you tapped Fuzzy on, on the phone, since you last wrote about them here.
		const missed = [...(fresh ? (open?.missedIds() ?? []) : []), ...this.phoneMissed()];
		if (!fresh && open?.running && this.settings.style === "simple") {
			await this.openView();
			return;
		}
		if (!fresh && open?.running) {
			if (!(await open.writeNext())) new Notice("Every question is in your note. Check them in the side bar.");
			return;
		}
		const notes = this.noteTopics();
		const obsi = this.obsiTopics();
		const seed = Math.floor(Date.now() / DAY);
		// The words you just missed, first. Then the list as always, without them again.
		const firstOf = (picks: Topic[]): Topic[] => {
			if (!missed.length) return picks;
			const all = new Map([...notes, ...this.allObsiTopics()].map((t) => [t.id, t]));
			const head = missed.map((id) => all.get(id)).filter((t): t is Topic => !!t);
			return [...head, ...picks.filter((t) => !missed.includes(t.id))];
		};
		// Due today counts as due now: no waiting minutes or hours for a card to come back.
		const now = dayEnd(Date.now());
		// One kind only, from the filter menu: every one of that kind, due first, then new, then the ones
		// that come later, soonest first. "Only due" in the menu hides those later ones.
		// One tag only, from the filter menu: only topics from notes with that tag. Words and cards have no tags.
		const kindOn = !!this.settings.listKind && this.kindCounts().has(this.settings.listKind);
		const only = kindOn ? this.settings.listKind : "";
		const { tag, without } = this.tagFilter();
		if (only || tag) {
			const all = [...notes, ...(tag && !without ? [] : this.allObsiTopics())].filter((t) => (!only || this.topicKind(t) === only) && this.passesTag(t, { tag, without }));
			const byId = new Map(all.map((t) => [t.id, t]));
			const order = orderAll(this.queue(all), now, seed, true);
			const picks = order.map((q) => byId.get(q.path)).filter((t): t is Topic => !!t);
			const v = await this.openView();
			v.start(firstOf(picks).map((t) => this.turnFor(t, notes)));
			return;
		}
		const pick = (list: Topic[], n: number) => {
			const byId = new Map(list.map((t) => [t.id, t]));
			return pickSession(this.queue(list), now, n, seed)
				.map((q) => byId.get(q.path))
				.filter((t): t is Topic => !!t);
		};
		// "Everything due" and "Everything": one list of notes and words together, the due ones first.
		const everything = () => {
			const all = [...notes, ...obsi];
			const byId = new Map(all.map((t) => [t.id, t]));
			return orderAll(this.queue(all), now, seed, this.settings.show === "all")
				.map((q) => byId.get(q.path))
				.filter((t): t is Topic => !!t);
		};
		const picks = firstOf(this.settings.show === "few" ? [...pick(notes, this.settings.sessionSize), ...pick(obsi, this.settings.obsiPerSession)] : everything());
		if (quiet) {
			if (picks.length) this.views()[0]?.start(picks.map((t) => this.turnFor(t, notes)));
			return;
		}
		if (!notes.length && !obsi.length) new Notice(`No topics yet. Add the tag #${this.tagName()} to a note.`);
		else if (!picks.length) new Notice(`Nothing to write now.${this.nextDueLabel() ? " Next topic: " + this.nextDueLabel() + "." : ""}`);
		const v = await this.openView();
		if (picks.length) v.start(picks.map((t) => this.turnFor(t, notes)));
		else v.refresh();
	}

	/** The edits that take the check colors off: in the selected text, else in the whole note. */
	private colorEdits(editor: Editor): EditorChange[] {
		const text = editor.getValue();
		const sel = editor.listSelections().map((r) => {
			const a = editor.posToOffset(r.anchor);
			const b = editor.posToOffset(r.head);
			return [Math.min(a, b), Math.max(a, b)];
		}).filter(([a, b]) => b > a);
		return colorRemovals(text)
			.filter((c) => !sel.length || sel.some(([a, b]) => c.to > a && c.from < b))
			.map((c) => ({ from: editor.offsetToPos(c.from), to: editor.offsetToPos(c.to), text: c.text }));
	}

	/** Takes the check colors off, as one edit (one undo). Your cursor and scroll stay where they are. */
	removeColors(editor: Editor) {
		const changes = this.colorEdits(editor);
		if (!changes.length) return;
		editor.transaction({ changes });
		new Notice(changes.length === 1 ? "Removed 1 check color." : `Removed ${changes.length} check colors.`);
	}

	/** When you tapped Fuzzy on this topic in an Obsi app's quick look, after you last wrote about it here. 0: not. */
	fuzzyAt(id: string): number {
		return fuzzySince(this.topicFuzzy, this.data.wroteAt, id);
	}

	/** Where a highlight sits, by note path, so the next look is quick. */
	private highlightPlaces = new Map<string, string>();

	/**
	 * The note an Obsi highlight is in, found by the block id the app ends it with. Obsidian already knows every
	 * note's block ids, so no note is read. The Obsi folder is looked at first. Null when it is not in the vault.
	 */
	highlightNote(o: ObsiItem): { file: TFile; block: string } | null {
		if (!o.hid) return null;
		const block = highlightBlockId(o.hid);
		const has = (f: TFile | null) => !!f && !!this.app.metadataCache.getFileCache(f)?.blocks?.[block];
		const known = this.app.vault.getFileByPath(this.highlightPlaces.get(block) ?? "");
		if (known && has(known)) return { file: known, block };
		const root = this.obsiFolder ? this.obsiFolder + "/" : "";
		const files = this.app.vault.getMarkdownFiles();
		const first = root ? files.filter((f) => f.path.startsWith(root)) : [];
		for (const f of [...first, ...files.filter((f) => !root || !f.path.startsWith(root))]) {
			if (!has(f)) continue;
			this.highlightPlaces.set(block, f.path);
			return { file: f, block };
		}
		return null;
	}

	/** A quote or highlight as a citation for the note at `from`: see quoteCitation. */
	citation(o: ObsiItem, from: string): string {
		const at = this.highlightNote(o);
		const link = at ? `${this.app.metadataCache.fileToLinktext(at.file, from, true)}#^${at.block}` : "";
		return quoteCitation(o.word, o.source || (at ? at.file.basename : ""), link);
	}

	/** Opens the note a highlight is in, at the highlight. */
	async openHighlight(o: ObsiItem, newTab = true): Promise<boolean> {
		const at = this.highlightNote(o);
		if (!at) return false;
		await this.app.workspace.openLinkText(`${at.file.path}#^${at.block}`, "", newTab);
		return true;
	}

	/** Topics you tapped Fuzzy on in an app after you last wrote about them here, the newest first. */
	phoneMissed(): string[] {
		return stillFuzzy(this.topicFuzzy, this.data.wroteAt);
	}

	/** "Idea", "Picture", "Word", "Card", "Quote" or "Highlight". */
	topicKind(t: Topic): string {
		return kindLabel(t, !!t.file && !t.part && !!cueImage(this.app, t.file));
	}

	/** Every Obsi item that Settings lets in, with no limit a session. */
	private allObsiTopics(): Topic[] {
		const s = this.settings;
		return this.obsiAll.filter((o) => o.kind !== "card" && s.shows[o.kind] !== false && (s.obsiKnown || !this.isKnown(o))).map((o) => ({ id: o.id, title: itemTitle(o), file: null, obsi: o }));
	}

	/** How many of each kind you have, for the filter menu. Kinds with none are left out. */
	kindCounts(): Map<string, number> {
		const out = new Map<string, number>();
		for (const t of [...this.noteTopics(), ...this.allObsiTopics()]) {
			const k = this.topicKind(t);
			out.set(k, (out.get(k) ?? 0) + 1);
		}
		return out;
	}

	/** The tags on your topic notes, with how many topics have each, for the filter menu. Your topic tag is left out. */
	tagCounts(): Map<string, number> {
		const out = new Map<string, number>();
		const own = new Set(this.settings.tags.map((t) => tagOf(t).slice(1)));
		for (const t of this.noteTopics()) {
			const cache = t.file ? this.app.metadataCache.getFileCache(t.file) : null;
			const tags = new Set((cache ? (getAllTags(cache) ?? []) : []).map((x) => x.slice(1).toLowerCase()));
			for (const x of tags) if (!own.has(x) && ![...own].some((o) => x.startsWith(o + "/"))) out.set(x, (out.get(x) ?? 0) + 1);
		}
		return new Map([...out].sort((a, b) => a[0].localeCompare(b[0])));
	}

	/** The tag filter from the menu: only notes with the tag, or ("-tag") every topic without it. */
	tagFilter(): { tag: string; without: boolean } {
		const raw = this.settings.listTag;
		// No tag picked: nothing to count.
		if (!raw) return { tag: "", without: false };
		const without = raw.startsWith("-");
		const tag = without ? raw.slice(1) : raw;
		return this.tagCounts().has(tag) ? { tag, without } : { tag: "", without: false };
	}

	/** Does the topic pass the menu's tag filter? */
	passesTag(t: Topic, filter = this.tagFilter()): boolean {
		const { tag, without } = filter;
		return !tag || this.topicHasTag(t, tag) !== without;
	}

	/** Is the topic's note tagged [tag] (or a tag inside it, like bio/heart)? */
	topicHasTag(t: Topic, tag: string): boolean {
		return !!t.file && hasTag(this.app, t.file, tag);
	}

	/** Builds the list again, for example after a new filter. */
	async rebuildList() {
		await this.restart();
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
		v.start(this.topicsOf(file).map((t) => this.turnFor(t, notes)));
	}

	/** The Sync folders of the Obsi apps in this vault, like "Obsi/ObsiRead/Sync". */
	private syncFolders: string[] = [];

	/**
	 * Uses the apps' schedule for a word, highlight or note when the apps answered it after this plugin
	 * did. So a thing you practised on the phone does not come up here too soon, and the other way round.
	 */
	private takeAppSchedules() {
		if (this.settings.obsiSync === "off") return;
		let changed = false;
		const take = (id: string, c: AppCard | undefined) => {
			const theirs = fromAppCard(c);
			const mine = this.data.cards[id];
			if (!theirs || (mine && mine.lastAt >= theirs.lastAt)) return;
			this.data.cards[id] = { ...theirs, recent: mine?.recent ?? [] };
			changed = true;
		};
		for (const o of this.obsiAll) take(o.id, o.card);
		for (const [path, c] of this.topicCards) take(path, c);
		if (changed) this.saveSoon();
	}

	/** A file this plugin writes itself: reading it again would only find its own changes. */
	private isOwnFile(path: string): boolean {
		const device = this.syncDevice();
		return path.endsWith(`-${device}.json`) && /\/Sync\/(vocabulary|review|topics|cards)-/.test(path);
	}

	/** Changes or makes one file. Errors go to the console only: sharing must never stop a review. */
	private async writeFile(path: string, make: (old: string | null) => string) {
		try {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (f instanceof TFile) await this.app.vault.process(f, (old) => make(old));
			else {
				await ensureFolder(this.app, path.slice(0, path.lastIndexOf("/")));
				await this.app.vault.create(path, make(null));
			}
		} catch (e) {
			console.error("Spaced Writing: could not write", path, e);
		}
	}

	syncTopicsSoon(wait = 3000) {
		window.clearTimeout(this.topicsTimer);
		this.topicsTimer = window.setTimeout(() => void this.syncTopics(), wait);
	}

	/**
	 * Writes every topic note, with its schedule, to Obsi/Spaced Writing/Sync/topics-<device>.json, so the
	 * apps can show them too. Only when sharing is "both ways" and an Obsi folder is in the vault.
	 */
	private async syncTopics() {
		const root = this.obsiFolder || "Obsi";
		if (this.settings.obsiSync !== "both" || !(this.app.vault.getAbstractFileByPath(root) instanceof TFolder)) return;
		const vault = this.app.vault.getName();
		const now: Record<string, unknown> = {};
		for (const f of topicFiles(this.app, this.settings)) {
			const raw = await this.app.vault.cachedRead(f).catch(() => "");
			for (const t of this.topicsOf(f)) {
				const part = t.part ? sectionUnder(raw, t.part) : raw;
				const text = plainText(part, 600);
				const images = this.picturePaths(part, f.path);
				const card = this.data.cards[t.id];
				now[t.id] = { id: t.id, title: t.title, text, ...(images.length ? { images } : {}), path: f.path, vault, card: card ? sharedCard(card, t.id) : null };
			}
		}
		const device = this.syncDevice();
		await this.syncCardNotes(root, device);
		const out = topicsFile(this.data.topicSync, now, device, Date.now(), hashId);
		const path = `${root}/${OWN_APP_FOLDER}/Sync/topics-${device}.json`;
		if (!out.changed && this.app.vault.getAbstractFileByPath(path)) return;
		await this.writeFile(path, () => out.text);
		this.data.topicSync = out.state;
		this.saveSoon();
	}

	/**
	 * Cards from card notes, for the apps: Obsi/Spaced Writing/Sync/cards-<device>.json. Cards.md the apps
	 * read themselves. Each item: id, kind ("card" or "quote"), front, back, the cloze line, the source and
	 * the note's path.
	 */
	private async syncCardNotes(root: string, device: string) {
		const now: Record<string, unknown> = {};
		for (const o of this.obsiAll) {
			if (!o.file) continue;
			now[o.id] = { id: o.id, kind: o.kind, front: o.word, back: o.meaning, ...(o.full ? { full: o.full, context: o.context } : {}), ...(o.source ? { source: o.source } : {}), path: o.file };
		}
		const out = topicsFile(this.data.cardSync, now, device, Date.now(), hashId);
		const path = `${root}/${OWN_APP_FOLDER}/Sync/cards-${device}.json`;
		if (!out.changed && (this.app.vault.getAbstractFileByPath(path) || !Object.keys(now).length)) return;
		await this.writeFile(path, () => out.text);
		this.data.cardSync = out.state;
		this.saveSoon();
	}

	/**
	 * The pictures a note shows, as full vault paths ("Attachments/heart.png"), found the way Obsidian finds
	 * them. A link to no file, or to a web address, is left out. At most 6.
	 */
	private picturePaths(md: string, from: string): string[] {
		const out: string[] = [];
		for (const link of imageEmbeds(md, 50)) {
			let name = link.replace(/[?#].*$/, "");
			try {
				name = decodeURI(name);
			} catch {
				// Not encoded: keep it as written.
			}
			const dest = /^[a-z]+:/i.test(name) ? null : this.app.metadataCache.getFirstLinkpathDest(name, from);
			if (dest && !out.includes(dest.path)) out.push(dest.path);
			if (out.length >= 6) break;
		}
		return out;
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
		const device = this.syncDevice();
		// A highlight: its card goes into Obsi/<App>/Sync/review-<device>.json, by the highlight's id.
		if (o.kind === "highlight" && o.hid && o.folder) {
			const card = sharedCard(s, o.hid);
			o.card = card;
			const put = { [o.hid]: { at: now, data: card } };
			await this.writeFile(`${this.obsiFolder || "Obsi"}/${o.folder}/Sync/review-${device}.json`, (old) => putInSyncFile(old, device, put, now));
			return;
		}
		const word = reviewedWord(o, s, right, now);
		o.data = word;
		o.card = word.card as AppCard;
		const put = { [o.word.toLowerCase()]: { at: now, data: word } };
		for (const dir of this.syncFolders) await this.writeFile(`${dir}/vocabulary-${device}.json`, (old) => putInSyncFile(old, device, put, now));
	}

	/** Is this a card note: categories has [[Cards]], or it has the tag #card? */
	isCardNote(path: string): boolean {
		const f = this.app.vault.getAbstractFileByPath(path);
		if (!(f instanceof TFile) || f.extension !== "md") return false;
		const cache = this.app.metadataCache.getFileCache(f);
		const cats = cache?.frontmatter?.categories as unknown;
		const list = Array.isArray(cats) ? cats : typeof cats === "string" ? [cats] : [];
		if (list.some((c) => typeof c === "string" && /^\[\[(.*\/)?cards(\|.*)?\]\]$/i.test(c.trim()))) return true;
		return hasTag(this.app, f, "card");
	}

	/** Every card note in the vault. Templates are not cards. */
	cardNotes(): TFile[] {
		const skip = templateFolders(this.app);
		return this.app.vault.getMarkdownFiles().filter((f) => !inFolders(f.path, skip) && this.isCardNote(f.path));
	}

	/** Obsi/Cards.md: where new cards and quotes go. The apps read it too. */
	cardsPath(): string {
		return `${this.obsiFolder || "Obsi"}/Cards.md`;
	}

	private async changeCards(change: (old: string) => string, path = this.cardsPath()): Promise<boolean> {
		try {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (f instanceof TFile) await this.app.vault.process(f, change);
			else {
				await ensureFolder(this.app, path.slice(0, path.lastIndexOf("/")));
				await this.app.vault.create(path, change("# Cards\n"));
			}
		} catch (e) {
			new Notice(`Could not save to ${path}: ${e instanceof Error ? e.message : String(e)}`);
			return false;
		}
		// Read again now, not in a moment, so the new one is in the list at once.
		await this.loadObsi();
		return true;
	}

	addCardLine(front: string, back: string, reversed = false): Promise<boolean> {
		this.added.push(front);
		if (reversed) this.added.push(back);
		return this.changeCards((old) => appendCard(old, front, back, reversed));
	}

	/**
	 * The quote the cursor is on, in the shape Clips, Reel and the Obsi apps write, with the note's name as its source
	 * when it names none. Null in Cards.md (its quotes are in the list already) and off a quote.
	 */
	private quoteAtCursor(editor: Editor, file: TFile | null): FoundQuote | null {
		if (file?.path === this.cardsPath()) return null;
		// Only the lines near the cursor: a quote and its note are short, and a note can be a whole book.
		const at = editor.getCursor().line;
		const from = Math.max(0, at - 60);
		const to = Math.min(editor.lineCount() - 1, at + 30);
		const lines: string[] = [];
		for (let n = from; n <= to; n++) lines.push(editor.getLine(n));
		const q = quoteAt(lines, at - from);
		return q ? { text: q.text, source: q.source || file?.basename || "" } : null;
	}

	/** Puts the quote in Cards.md, so it is a quote to write about here and in the Obsi apps. */
	async reviewQuote(q: FoundQuote): Promise<boolean> {
		const card = quoteCard(q);
		if (!card) return false;
		if (this.obsiAll.some((o) => o.id === card.id)) {
			new Notice("This quote is in your list already.");
			return false;
		}
		this.added.push(card.word);
		if (!(await this.changeCards((old) => appendQuote(old, q.text, q.source)))) return false;
		const off = this.settings.shows.quote === false || this.settings.obsiPerSession <= 0;
		new Notice(off ? `Saved in ${this.cardsPath()}. Turn on Quotes in Settings to write about it.` : `Added to your list. Saved in ${this.cardsPath()}.`);
		return true;
	}

	private mouse: { x: number; y: number } | null = null;

	/** Where a word's note is. */
	wordNotePath(word: string): string {
		return normalizePath(`${this.settings.wordFolder}/${wordFileName(word)}.md`);
	}

	/**
	 * A saved word's word note, read back for its card, and a link to it. Null when it has none. pos and
	 * say come from the properties as Obsidian reads them.
	 */
	async wordCard(o: ObsiItem): Promise<{ card: WordCard; link: string } | null> {
		if (o.kind !== "word") return null;
		const f = this.app.vault.getFileByPath(this.wordNotePath(o.word));
		if (!f) return null;
		const card = readWordNote(await this.app.vault.cachedRead(f));
		const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
		if (typeof fm?.pos === "string") card.pos = fm.pos;
		if (typeof fm?.say === "string") card.say = fm.say;
		return { card, link: `Word note: [[${f.path.replace(/\.md$/, "")}|${f.basename}]]` };
	}

	/** The word note's meanings and use, short, for AI. Empty when there is no word note. */
	async wordReference(word: string): Promise<string[]> {
		const f = this.app.vault.getFileByPath(this.wordNotePath(word));
		return f ? wordNoteReference(await this.app.vault.cachedRead(f)) : [];
	}

	/**
	 * May this plugin write the word note? Only a new one, or one it wrote itself that you have not
	 * changed since. A note you made or changed is never written. Only in the word notes folder.
	 */
	private async mayWriteWordNote(path: string): Promise<"new" | "mine" | false> {
		const folder = normalizePath(this.settings.wordFolder) + "/";
		if (!path.startsWith(folder) || path.slice(folder.length).includes("/")) return false;
		const f = this.app.vault.getAbstractFileByPath(path);
		if (!f) return "new";
		if (!(f instanceof TFile)) return false;
		const was = this.data.wordNotes[path];
		if (!was) return false;
		return hashId(await this.app.vault.read(f)) === was ? "mine" : false;
	}

	/**
	 * Word notes made before the ai-made tag get it, so every AI note can be found or filtered out.
	 * A note still as the plugin made it stays "made by the plugin": its saved fingerprint is updated.
	 */
	private async tagAiNotes() {
		const folder = normalizePath(this.settings.wordFolder) + "/";
		for (const f of this.app.vault.getMarkdownFiles()) {
			if (!f.path.startsWith(folder)) continue;
			const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
			if (typeof fm?.madeBy !== "string") continue;
			const tags: unknown = fm.tags;
			const list = Array.isArray(tags) ? tags.map(String) : typeof tags === "string" ? tags.split(/[\s,]+/) : [];
			if (list.includes(AI_TAG)) continue;
			try {
				const wasMine = (await this.mayWriteWordNote(f.path)) === "mine";
				await this.app.fileManager.processFrontMatter(f, (m: Record<string, unknown>) => {
					m.tags = [...list.filter(Boolean), AI_TAG];
				});
				if (wasMine) this.data.wordNotes[f.path] = hashId(await this.app.vault.read(f));
			} catch (e) {
				console.error("Spaced Writing: could not tag", f.path, e);
			}
		}
		this.saveSoon();
	}

	/** Is this word's note one to make, or to make again (made by the main AI, and the heavy one is set up now)? */
	private async wordNoteWanted(word: string): Promise<boolean> {
		const path = this.wordNotePath(word);
		const may = await this.mayWriteWordNote(path);
		if (may === "new") return true;
		if (may !== "mine" || !this.ai.deepUsable()) return false;
		const f = this.app.vault.getFileByPath(path);
		const by: unknown = f ? (this.app.metadataCache.getFileCache(f)?.frontmatter)?.madeBy : undefined;
		return typeof by === "string" && by !== this.settings.deep.model;
	}

	/** Writes one word note. Gives what happened, in plain words. */
	async makeWordNote(o: ObsiItem, force = false): Promise<"made" | "kept" | "failed"> {
		const path = this.wordNotePath(o.word);
		if (!(force ? await this.mayWriteWordNote(path) : await this.wordNoteWanted(o.word))) return "kept";
		// The dictionary first: it is the source the meanings point to.
		const dict = await fetchDictEntry(o.word);
		const got = await this.ai.wordNote(o.word, o.shown ?? o.meaning ?? "", dict, this.settings.deep.think);
		if (!got) return "failed";
		const text = wordNoteText(o.word, o.shown ?? o.meaning ?? "", got.note, moment().format("YYYY-MM-DD"), got.model, dict ? (dict.source ?? wiktionaryUrl(o.word)) : undefined);
		// Asked again just before writing: you may have changed it while AI was busy.
		const may = await this.mayWriteWordNote(path);
		if (!may) return "kept";
		try {
			const f = this.app.vault.getFileByPath(path);
			if (f) {
				// Checked again inside the write, so an edit made a moment before is never written over.
				let wrote = false;
				const was = this.data.wordNotes[path];
				await this.app.vault.process(f, (cur) => {
					if (!was || hashId(cur) !== was) return cur;
					wrote = true;
					return text;
				});
				if (!wrote) return "kept";
			} else {
				await ensureFolder(this.app, normalizePath(this.settings.wordFolder));
				await this.app.vault.create(path, text);
			}
		} catch (e) {
			this.ai.lastError = `Could not save ${path}: ${e instanceof Error ? e.message : String(e)}`;
			console.error("Spaced Writing:", this.ai.lastError);
			return "failed";
		}
		this.data.wordNotes[path] = hashId(text);
		this.saveSoon();
		return "made";
	}

	private wordNotesBusy = false;
	/** The saved words seen last time, to find the ones you just added. Null before the first load. */
	private seenWords: Set<string> | null = null;

	/** What Make word notes would do: each word, and if its note is new or made again. Nothing is written. */
	async wordNotePlan(): Promise<{ plan: WordNotePlan[]; kept: number }> {
		const plan: WordNotePlan[] = [];
		let kept = 0;
		const seen = new Set<string>();
		for (const o of this.obsiAll) {
			if (o.kind !== "word" || !o.word.trim()) continue;
			const path = this.wordNotePath(o.word);
			if (seen.has(path)) continue;
			seen.add(path);
			const may = await this.mayWriteWordNote(path);
			if (may === "new") plan.push({ o, path, what: "new" });
			else if (await this.wordNoteWanted(o.word)) {
				const f = this.app.vault.getFileByPath(path);
				const by: unknown = f ? this.app.metadataCache.getFileCache(f)?.frontmatter?.madeBy : undefined;
				plan.push({ o, path, what: "again", by: typeof by === "string" ? by : "another AI" });
			} else if (!may && this.app.vault.getFileByPath(path)) kept++;
		}
		return { plan, kept };
	}

	/** Shows what would be made, and makes only what you pick. */
	async openWordNotes() {
		const { plan, kept } = await this.wordNotePlan();
		new WordNotesModal(this, plan, kept).open();
	}

	/** Makes the word notes for these words, one at a time. Gives how many were made. */
	async makeWordNotes(todo: ObsiItem[], progress?: (done: number, made: number) => void, stop?: () => boolean): Promise<number> {
		if (this.wordNotesBusy || !this.ai.heavy()) return 0;
		this.wordNotesBusy = true;
		let made = 0;
		let done = 0;
		try {
			for (const o of todo) {
				if (this.unloaded || stop?.()) break;
				const r = await this.makeWordNote(o).catch((e: unknown): "failed" => {
					this.ai.lastError = e instanceof Error ? e.message : String(e);
					return "failed";
				});
				done++;
				if (r === "made") made++;
				progress?.(done, made);
				if (r === "failed") break;
				await sleep(800);
			}
		} finally {
			this.wordNotesBusy = false;
		}
		return made;
	}

	/** With "When I add a word" on: a note for each word just added. Only new notes. */
	private newWordNotes() {
		const first = !this.seenWords;
		const seen = newlySeen(
			this.seenWords,
			this.obsiAll.filter((o) => o.kind === "word").map((o) => o.id),
		);
		this.seenWords = seen.seen;
		if (first || !this.settings.wordNotes || !this.ai.heavy()) return;
		const ids = new Set(seen.added);
		const added = this.obsiAll.filter((o) => o.kind === "word" && ids.has(o.id) && o.word.trim());
		if (!added.length || added.length > 20) return;
		void (async () => {
			const fresh: ObsiItem[] = [];
			for (const o of added) if ((await this.mayWriteWordNote(this.wordNotePath(o.word))) === "new") fresh.push(o);
			// Make word notes is running already: it makes them.
			if (!fresh.length || this.wordNotesBusy) return;
			const made = await this.makeWordNotes(fresh);
			const missed = fresh.filter((o) => !this.app.vault.getFileByPath(this.wordNotePath(o.word)));
			if (made) new Notice(`Made a word note for ${fresh.filter((o) => !missed.includes(o)).map((o) => o.word).join(", ")}.`);
			if (missed.length) new Notice(`No word note for ${missed.map((o) => o.word).join(", ")}. ${this.ai.lastError || "AI did not answer."}`);
		})().catch((e: unknown) => console.error("Spaced Writing: word notes", e));
	}

	/**
	 * A word you point at with the mouse, in a note or in the side bar, or else the word at the cursor:
	 * the whole dictionary entry and, with AI on, a deeper note. Pressed again, the pop-up closes.
	 */
	explainWord(atCursor = false) {
		if (ExplainPopup.closeOpen()) return;
		const at = atCursor ? null : this.mouse;
		const over = at ? activeDocument.elementFromPoint(at.x, at.y) : null;
		let word = "";
		let sentence = "";
		let x = at?.x ?? 0;
		let y = at?.y ?? 0;
		// A row in the side bar.
		const rowId = over?.closest<HTMLElement>(".sw-thing")?.dataset.swId;
		const row = rowId ? this.obsiAll.find((o) => o.id === rowId && o.kind === "word") : undefined;
		if (row) word = row.word;
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		const cm = (view?.editor as unknown as { cm?: EditorView } | undefined)?.cm;
		if (!word && cm) {
			let pos = at && over && cm.dom.contains(over) ? cm.posAtCoords({ x: at.x, y: at.y }) : null;
			if (pos === null) {
				pos = cm.state.selection.main.head;
				const c = cm.coordsAtPos(pos);
				if (c) {
					x = c.left;
					y = c.bottom - 14;
				}
			}
			const line = cm.state.doc.lineAt(pos);
			const ch = pos - line.from;
			word = wordAt(line.text, ch);
			// The sentence the word is in, for AI to say if it fits.
			const re = /[^.!?]+[.!?]*/g;
			for (let m = re.exec(line.text); m; m = re.exec(line.text)) if (ch >= m.index && ch <= m.index + m[0].length) sentence = m[0];
			sentence = sentence.replace(/==(\u{1F7E2}|\u{1F7E1}|\u{1F534})?/gu, "");
		}
		if (!word) {
			new Notice(Platform.isMobile ? "Put the cursor on a word first." : "Point at a word, or put the cursor on one, then try again.");
			return;
		}
		// Your saved word, when it is one, also in another form ("didactically" for "didactic").
		const saved = this.obsiAll.filter((o) => o.kind === "word");
		const hit = row ? null : wordsIn(word, saved.map((o) => o.word), 1)[0];
		const mine = row ?? (hit ? saved.find((o) => o.word === hit.word) : undefined);
		const base = mine?.word ?? word;
		const meaning = mine ? (mine.shown ?? mine.meaning ?? "") : "";
		new ExplainPopup(this.app, x, y, {
			word: base,
			written: word,
			mine: meaning,
			dict: fetchDictEntry(base).then((d) => d ?? (base.toLowerCase() !== word.toLowerCase() ? fetchDictEntry(word) : null)),
			ai: this.ai.usable() ? this.ai.explainWord(base, meaning, sentence) : null,
			like: mine ? this.wordCard(mine).then((n) => (n ? n.card.like.map((l) => l.word) : null)) : undefined,
			note: mine
				? {
						exists: !!this.app.vault.getFileByPath(this.wordNotePath(mine.word)),
						open: () => void this.app.workspace.openLinkText(this.wordNotePath(mine.word), "", true),
						make: this.ai.heavy() ? async () => (await this.makeWordNotes([mine])) > 0 : null,
					}
				: undefined,
		});
	}

	/** Your words to check for: saved words, and cards with a short front. */
	private checkableWords(): ObsiItem[] {
		return this.obsiAll.filter((o) => o.kind === "word" || (o.kind === "card" && !o.full && o.word.split(/\s+/).length <= 3 && !/[?!]/.test(o.word)));
	}

	/** Check my words: color each checked word in the note, green when right, red when wrong. */
	private colorInNote(editor: Editor, text: string, checks: { found: string; right: boolean; almost: boolean; para: number }[]): string {
		return this.putInNote(
			editor,
			text,
			colorByParagraph(
				text,
				checks.filter((c) => c.found).map((c) => ({ found: c.found, color: c.right ? "right" : c.almost ? "almost" : "wrong", para: c.para })),
			),
		);
	}

	/** Puts [colored] where [text] is in the note. Gives the paragraph as it is now. */
	private putInNote(editor: Editor, text: string, colored: string): string {
		if (colored === text) return text;
		// You may have written more while AI answered: find the paragraph where it is now.
		const at = editor.getValue().indexOf(text);
		if (at < 0) return text;
		editor.replaceRange(colored, editor.offsetToPos(at), editor.offsetToPos(at + text.length));
		// The new text is not a new paragraph to check.
		this.autoDone.add(colored.trim());
		return colored;
	}

	/**
	 * The cursor came back under a topic's heading, and the list has no AI answer for it (Obsidian restarted,
	 * or the list was made again). What is under the heading was checked before: show that answer again.
	 * AI is not asked again.
	 */
	async restoreCheck(editor: Editor, id: string): Promise<boolean> {
		const sec = sectionAt(editor);
		const text = paragraphAt(editor);
		const whole = this.settings.ai.checkScope === "paragraph" ? text : sec.text || text;
		if (!whole) return false;
		const before = this.data.checked[checkKey(whole)]?.topic;
		if (!before || before.id !== id) return false;
		const notes = this.noteTopics();
		const known = notes.find((n) => n.id === id);
		const v = this.views()[0];
		if (!known || !v) return false;
		await v.showTopicCheck(this.turnFor(known, notes), whole, before.ai);
		return true;
	}

	/** Check my words: the paragraph at the cursor, every saved word in it, even spelled wrong. */
	/**
	 * Check my words (Alt+K): checks the paragraph at the cursor two ways. The topic in your list it is
	 * about opens, with the paragraph as your answer. And AI checks each saved word in it.
	 */
	async checkWords(editor: Editor) {
		// Everything under the heading above is checked, words and topic (a setting can make it the paragraph).
		const sec = sectionAt(editor);
		// On a blank line, as after a quote you put in: what you wrote under the heading.
		const text = paragraphAt(editor) || (this.settings.ai.checkScope === "paragraph" ? "" : sec.text);
		if (!text) {
			new Notice("Put the cursor in a paragraph you wrote.");
			return;
		}
		const heading = sec.heading;
		const whole = this.settings.ai.checkScope === "paragraph" ? text : sec.text || text;
		const topicKey = checkKey(whole);
		// Checked before, and nothing under the heading changed: show what it said then. AI is not asked again.
		const before = heading ? this.data.checked[topicKey]?.topic : undefined;
		let known = before ? this.noteTopics().find((n) => n.id === before.id) : undefined;
		// A check from before could be for a topic the heading does not name: it is not kept.
		if (before && known && !headingFits(heading, { ...known, file: known.file?.basename, obsi: !!known.obsi })) {
			const entry = this.data.checked[topicKey];
			if (entry) delete entry.topic;
			this.saveSoon();
			known = undefined;
		}
		if (before && known) {
			const v = await this.openView();
			if (v) {
				await v.showTopicCheck(this.turnFor(known, this.noteTopics()), whole, before.ai);
				this.liveCheck = { key: topicKey, id: known.id, head: sec.line };
				return;
			}
		}
		const v = this.views()[0];
		const topic = v && heading ? await v.checkWriting(ownWords(whole).trim() || whole, heading) : false;
		if (!this.ai.usable()) {
			if (topic === false) new Notice("Check my words needs AI. Turn it on in Settings → Spaced Writing → AI check.");
			return;
		}
		this.autoDone.add(text);
		this.autoDone.add(whole);
		// With a topic found, say nothing more when no saved word is in it.
		const now = await this.checkText(whole, topic !== false, editor);
		// Kept with what is under the heading: Alt+K there again, with nothing changed, shows this check again.
		if (topic) {
			const kept = this.data.checked[topicKey] ?? { at: Date.now(), checks: [] };
			this.data.checked[topicKey] = { ...kept, at: Date.now(), topic };
			this.liveCheck = { key: topicKey, id: topic.id, head: sec.line };
			this.shownCheck = checkKey(text);
			this.saveSoon();
		}
		// The parts of your writing about the topic that are wrong go red, and partly right ones yellow,
		// anywhere under the heading. The word colors may have changed it: it is read again.
		if (topic && topic.ai && this.settings.ai.colorWords) {
			const marks = [...(topic.ai?.unclear ?? []).map((quote) => ({ quote, color: "almost" as const })), ...(topic.ai?.wrong ?? []).map((quote) => ({ quote, color: "wrong" as const }))];
			const fresh = whole !== text && sec.line >= 0 ? sectionAt(editor, sec.line).text : now;
			if (fresh) this.putInNote(editor, fresh, markQuotes(fresh, marks));
		}
	}

	/**
	 * AI says if each saved word in the text is used right. The answers show under each word in the side
	 * bar. Quiet: by itself, after a paragraph. It says nothing when there are no words, and does not open
	 * a closed side bar.
	 */
	async checkText(text: string, quiet: boolean, editor?: Editor): Promise<string> {
		const own = ownWords(text);
		// The words in the side bar first: those are the ones you are writing with. Else every saved word.
		const inList = [
			...new Map(
				this.views()
					.flatMap((v) => v.listItems())
					.map((o) => [o.id, o]),
			).values(),
		].filter((o) => this.checkableWords().includes(o));
		let items = inList;
		let hits = wordsIn(
			own,
			items.map((o) => o.word),
			60,
		);
		if (!hits.length) {
			items = this.checkableWords();
			hits = wordsIn(
				own,
				items.map((o) => o.word),
				60,
			);
		}
		if (!hits.length) {
			if (!quiet) new Notice("No saved word and no topic in your list is in this paragraph. Start writing first, then write about a topic in the list.");
			return text;
		}
		const byWord = new Map(items.map((o) => [o.word, o]));
		const names = hits.map((h) => h.word);
		const wait = quiet ? null : new Notice(`Checking ${names.join(", ")}…`, 0);
		// Every use of each word, paragraph by paragraph: a word used again is checked again. At most 12 uses
		// go to AI at a time, and a word once in each group. Each group gets only the paragraphs its uses are in.
		const uses = usesIn(
			text,
			hits.map((h) => h.word),
			60,
		);
		const parts = splitParas(text);
		const groups: (typeof uses)[] = [];
		for (let r = 0; uses.some((u) => u.n === r); r++) {
			const round = uses.filter((u) => u.n === r);
			for (let i = 0; i < round.length; i += WORDS_PER_CHECK) groups.push(round.slice(i, i + WORDS_PER_CHECK));
		}
		let answers: (WordCheck[] | null)[];
		try {
			// Every real meaning of each word, from the dictionary (kept after the first time), for AI.
			const senses = new Map(
				await Promise.all(
					hits.map(async (h) => {
						const ref = await this.wordReference(h.word);
						if (ref.length) return [h.word, ref] as const;
						const d = await fetchDictEntry(h.word);
						// Short: a few meanings, and none for a word with only one (the saved meaning says it).
						const all = d ? d.senses.flatMap((x) => x.defs.slice(0, 2).map((y) => `${x.pos}: ${y.def}`)).slice(0, 5) : [];
						return [h.word, all.length > 1 ? all : []] as const;
					}),
				),
			);
			answers = await Promise.all(
				groups.map((g) => {
					const near = [...new Set(g.map((u) => u.para))].sort((a, b) => a - b).map((i) => parts[i]);
					return this.ai.checkWords(
						groups.length > 1 && near.length ? near.join("\n\n") : text,
						g.map((h) => ({ word: h.word, found: h.found, where: h.sentence, meaning: byWord.get(h.word)?.shown ?? byWord.get(h.word)?.meaning ?? "", senses: senses.get(h.word) ?? [] })),
					);
				}),
			);
		} catch (e) {
			console.error("Spaced Writing: Check my words", e);
			if (!quiet) new Notice(`Check my words failed: ${e instanceof Error ? e.message : String(e)}`);
			return text;
		} finally {
			// A "Checking…" notice that stays until it is hidden: always hidden.
			wait?.hide();
		}
		// Each answer, with the paragraph its use is in: for its color there.
		const each = answers.flatMap((a, i) => (a ?? []).map((c) => ({ ...c, para: groups[i].find((u) => u.word === c.word)?.para ?? -1 })));
		// The side bar shows one answer for each word: the worst use, so a wrong one is never hidden.
		const checks = answers.some((a) => a) ? worstPerWord(each) : null;
		if (!checks) {
			if (!quiet) new Notice(`AI did not answer. ${this.ai.lastError || "Try again in a moment."}`);
			return text;
		}
		this.saveCheck(text, checks);
		// Each word shows its answer under its row in the side bar. A word not in the list joins it.
		const now = editor && this.settings.ai.colorWords ? this.colorInNote(editor, text, each) : text;
		const back = this.app.workspace.getActiveViewOfType(MarkdownView)?.leaf ?? null;
		const found = checks.map((c) => byWord.get(c.word)).filter((o): o is ObsiItem => !!o);
		const notes = this.noteTopics();
		const turns = found.map((o) => this.turnFor({ id: o.id, title: itemTitle(o), file: null, obsi: o }, notes));
		const used = checks.filter((c) => c.found);
		if (quiet && !used.length) return now;
		const v = quiet ? (this.views()[0] ?? null) : await this.openView();
		if (!v) return now;
		v.leaveSaved();
		if (v.hasList) v.addTurns(turns);
		else v.start(turns);
		const marked = v.showUsage(
			checks.map((c) => ({ id: byWord.get(c.word)?.id ?? "", check: c })),
			this.settings.ai.markWrong,
			this.settings.ai.markRight,
		);
		if (!quiet) {
			await this.app.workspace.revealLeaf(v.leaf);
			if (back) this.app.workspace.setActiveLeaf(back, { focus: true });
		}
		const wrong = used.filter((c) => !c.right && !c.almost).length;
		const almost = used.filter((c) => c.almost).length;
		const marks = [
			marked.right.length ? `Marked right: ${marked.right.join(", ")}.` : "",
			marked.almost.length ? `Marked hard: ${marked.almost.join(", ")}.` : "",
			marked.wrong.length ? `Marked wrong: ${marked.wrong.join(", ")}.` : "",
		]
			.filter(Boolean)
			.join(" ");
		// By itself: a notice only when a word is not used right.
		if (quiet && !wrong && !almost) return now;
		const said = [wrong ? `${wrong} used wrong` : "", almost ? `${almost} almost right` : ""].filter(Boolean).join(", ");
		new Notice(
			!used.length ? "None of your words are used there." : `${said ? `${said}, of ${used.length}` : `All ${used.length} used right`}. See the side bar.${marks ? " " + marks : ""}`,
		);
		return now;
	}

	/** Keeps a paragraph's results, so going back to it shows them again. The newest ones are kept. */
	private saveCheck(text: string, checks: WordCheck[]) {
		const key = checkKey(text);
		if (!key) return;
		this.data.checked[key] = { ...this.data.checked[key], at: Date.now(), checks };
		const keys = Object.keys(this.data.checked);
		if (keys.length > MAX_CHECKS) {
			keys.sort((a, b) => this.data.checked[a].at - this.data.checked[b].at);
			for (const k of keys.slice(0, keys.length - MAX_CHECKS)) delete this.data.checked[k];
		}
		this.shownCheck = key;
		this.saveSoon();
	}

	/** The cursor is in a paragraph checked before: its results show in the side bar. Nothing is graded again. */
	private async showSavedAt(): Promise<boolean> {
		const editor = this.app.workspace.activeEditor?.editor;
		if (!editor || editor.somethingSelected()) return false;
		const para = checkKey(paragraphAt(editor));
		// Words checked with everything under the heading are kept with that, not with one paragraph.
		const key = para && !this.data.checked[para] ? checkKey(sectionAt(editor).text) || para : para;
		const v = this.views()[0];
		if (!v) return false;
		// Out of the paragraph Alt+K checked: its topic closes.
		if (this.liveCheck && (this.liveCheck.head >= 0 ? sectionAt(editor).line !== this.liveCheck.head : key !== this.liveCheck.key)) {
			v.closeItem(this.liveCheck.id);
			this.liveCheck = null;
		}
		// Still in the same paragraph, and its check is on screen: nothing to do.
		if (key && key === this.shownCheck) return false;
		const saved = key ? this.data.checked[key] : undefined;
		// Saved words only: a topic check shows again with Alt+K, in its own row.
		const byWord = new Map(this.checkableWords().map((o) => [o.word, o]));
		const found = (saved?.checks ?? []).map((c) => byWord.get(c.word)).filter((o): o is ObsiItem => !!o);
		// A blank line, or no saved word checked here: back to your list.
		if (!saved || !found.length) {
			this.shownCheck = "";
			v.leaveSaved();
			return false;
		}
		this.shownCheck = key;
		const notes = this.noteTopics();
		const turns = found.map((o) => this.turnFor({ id: o.id, title: itemTitle(o), file: null, obsi: o }, notes));
		// On a page of its own: the list you work on stays as it is, one click away.
		v.showSaved(
			turns,
			saved.checks.map((c) => ({ id: byWord.get(c.word)?.id ?? "", check: c })),
		);
		return true;
	}

	/** "120 paragraphs, about 95 KB." for Settings. */
	checksSize(): string {
		const n = Object.keys(this.data.checked).length;
		const kb = Math.max(1, Math.round(JSON.stringify(this.data.checked).length / 1024));
		return `${plural(n, "paragraph")}, about ${kb >= 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB"}.`;
	}

	clearChecks() {
		this.data.checked = {};
		this.shownCheck = "";
		this.saveSoon();
		for (const v of this.views()) v.leaveSaved();
		this.settingTab.update();
		new Notice("Saved word checks deleted.");
	}

	/** Now and then (once a week at most): a notice when the saved checks take much room. */
	private warnChecksSize() {
		if (JSON.stringify(this.data.checked).length < CHECKS_WARN_BYTES) return;
		if (Date.now() - this.data.checkedWarned < 7 * DAY) return;
		this.data.checkedWarned = Date.now();
		this.saveSoon();
		new Notice(`Saved word checks: ${this.checksSize()} Delete them in Settings → Spaced Writing → AI check.`, 12000);
	}

	/** Plain meanings of the words that meanings point to ("didactic" for "In a didactic manner."). */
	private baseMeanings = new Map<string, string>();

	/** Sets the better meaning when it is known already. Gives the word it points to when it is not. */
	private knownMeaning(o: ObsiItem): string | null {
		if (o.kind !== "word" || !o.meaning) return null;
		const p = pointsTo(o.meaning);
		if (!p) return null;
		const m = this.baseMeanings.get(p.base.toLowerCase()) ?? this.data.dict[p.base.toLowerCase()]?.meaning;
		if (m) o.shown = joinMeaning(p.lead, m);
		return m ? null : p.base;
	}

	/**
	 * A word whose meaning only points to another word ("In a didactic manner.") gets that word's meaning
	 * too, from the dictionary: "In a didactic way: instructive…". Offline, or when it is slow, the saved
	 * meaning shows. The saved meaning never changes.
	 */
	async fillMeaning(o: ObsiItem) {
		if (o.kind === "word") await this.lookUpWord(o.word);
		const base = this.knownMeaning(o);
		if (!base || !navigator.onLine) return;
		try {
			const url = `https://api.datamuse.com/words?sp=${encodeURIComponent(base)}&md=d&max=1`;
			const r = await Promise.race([requestUrl({ url, throw: false }), sleep(4000).then(() => null)]);
			const m = r && r.status === 200 ? firstMeaning(r.json) : "";
			if (!m) return;
			this.baseMeanings.set(base.toLowerCase(), m);
			// Kept, so it shows offline next time.
			const k = base.toLowerCase();
			this.data.dict[k] = { ...(this.data.dict[k] ?? { at: Date.now() }), meaning: this.data.dict[k]?.meaning ?? m };
			this.saveSoon();
			this.knownMeaning(o);
		} catch {
			// The saved meaning shows.
		}
	}

	/** What the dictionary says about a word, when it was looked up. */
	wordInfo(o: ObsiItem): WordInfo | undefined {
		return o.kind === "word" ? this.data.dict[o.word.toLowerCase()] : undefined;
	}

	/**
	 * Word details: the type, how to say it, an example (dictionaryapi.dev) and synonyms (the dictionary, and
	 * Datamuse's real synonyms). Asked once a word, then kept in data.json; asked again after an older look-up.
	 * Nothing when Word details is off or you are offline.
	 */
	async lookUpWord(word: string): Promise<boolean> {
		const k = word.trim().toLowerCase();
		const had = this.data.dict[k];
		if (!this.settings.wordDetails || !k || /\s/.test(k) || had?.v === WORD_INFO_V || !navigator.onLine) return false;
		const get = async (url: string): Promise<unknown> => {
			const r = await Promise.race([requestUrl({ url, throw: false }), sleep(5000).then(() => null)]);
			return r && r.status === 200 ? (r.json as unknown) : null;
		};
		try {
			const [dict, like] = await Promise.all([
				get(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(k)}`),
				get(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(k)}&max=10`),
			]);
			if (dict === null && like === null) return false;
			this.data.dict[k] = { ...parseWordInfo(dict, like, Date.now(), k), ...(had?.meaning ? { meaning: had.meaning } : {}) };
			this.saveSoon();
			return true;
		} catch {
			return false;
		}
	}

	private fetching = false;

	/** Looks up the words that have no details yet, one at a time, slowly, so the dictionaries are not flooded. */
	private async fetchDetails() {
		if (this.fetching || !this.settings.wordDetails) return;
		this.fetching = true;
		try {
			const todo = this.obsiAll.filter((o) => o.kind === "word" && !/\s/.test(o.word.trim()) && this.data.dict[o.word.toLowerCase()]?.v !== WORD_INFO_V);
			let n = 0;
			for (const o of todo) {
				if (this.unloaded || !this.settings.wordDetails || !navigator.onLine) break;
				if (await this.lookUpWord(o.word)) n++;
				if (n && n % 10 === 0) this.buildWordIndex();
				await sleep(1500);
			}
			if (n) this.buildWordIndex();
		} finally {
			this.fetching = false;
		}
	}

	/** The index for word suggestions: your words by the words in their meanings and their synonyms. */
	buildWordIndex() {
		const words = this.obsiAll.filter((o) => o.kind === "word" && !this.isKnown(o));
		this.wordIndex = suggestIndex(
			words.map((o) => {
				const info = this.data.dict[o.word.toLowerCase()];
				return { word: o.word, meaning: o.shown ?? (o.meaning && o.meaning !== "?" ? o.meaning : (info?.meaning ?? "")), synonyms: shownSynonyms(info) };
			}),
		);
	}

	/** A short meaning for a saved word, for the suggestion box. */
	meaningOf(word: string): string {
		const o = this.obsiAll.find((x) => x.kind === "word" && x.word === word);
		const info = this.data.dict[word.toLowerCase()];
		const m = o?.shown ?? (o?.meaning && o.meaning !== "?" ? o.meaning : (info?.meaning ?? ""));
		return cut(m, 70);
	}

	/** Your saved words, for the word list: words, and short cards when no Obsi app is in the vault. */
	myWords(): ObsiItem[] {
		return this.checkableWords();
	}

	/** A changed copy of a saved word, into this plugin's own file in each app's Sync folder. */
	private async putWord(o: ObsiItem, change: Record<string, unknown>) {
		const device = this.syncDevice();
		const now = Date.now();
		const put = { [o.word.toLowerCase()]: { at: now, data: { ...(o.data ?? { word: o.word }), ...change, at: now } } };
		for (const dir of this.syncFolders) await this.writeFile(`${dir}/vocabulary-${device}.json`, (old) => putInSyncFile(old, device, put, now));
		await this.loadObsi();
	}

	/** A new meaning for a word or a card. For a word, every app gets it too. */
	async editMeaning(o: ObsiItem, meaning: string): Promise<boolean> {
		const m = meaning.replace(/\s+/g, " ").trim();
		if (o.data && this.syncFolders.length) {
			await this.putWord(o, { meaning: m });
			return true;
		}
		let ok = false;
		await this.changeCards((old) => {
			const r = editCardBack(old, o.id, m);
			ok = r !== null;
			return r ?? old;
		}, o.file);
		return ok;
	}

	/**
	 * "I know it": it no longer comes up. A word is marked Known in the apps too. With `yes` false, you
	 * learn it again.
	 */
	async setKnown(o: ObsiItem, yes: boolean) {
		if (yes) this.data.known[o.id] = Date.now();
		else delete this.data.known[o.id];
		this.saveSoon();
		if (o.data && this.syncFolders.length && this.settings.obsiSync === "both") await this.putWord(o, { status: yes ? "mastered" : "learning" });
		else {
			this.buildWordIndex();
			this.updateStatus();
		}
		if (yes && !this.settings.obsiKnown) for (const v of this.views()) v.dropGone(new Set(this.obsiAll.filter((x) => !this.isKnown(x)).map((x) => x.id)));
	}

	/** Words come from the apps' files, and cards, clozes and quotes from Cards.md. Those can be deleted here. */
	canDelete(o: ObsiItem): boolean {
		return o.data ? this.syncFolders.length > 0 : o.kind !== "highlight";
	}

	/**
	 * Deletes a word from the apps' list (it goes on every device, as when you delete it in an app), or a
	 * card, cloze or quote from Cards.md. The notice has Undo.
	 */
	async deleteItem(o: ObsiItem) {
		const name = cut(o.word, 40);
		let undo: () => Promise<unknown>;
		if (o.data) {
			const device = this.syncDevice();
			const key = o.word.toLowerCase();
			const write = async (gone: boolean) => {
				const now = Date.now();
				const put = { [key]: { at: now, data: { ...o.data, gone, at: now } } };
				for (const dir of this.syncFolders) await this.writeFile(`${dir}/vocabulary-${device}.json`, (old) => putInSyncFile(old, device, put, now));
				await this.loadObsi();
			};
			await write(true);
			undo = () => write(false);
		} else {
			let before = "";
			let after = "";
			const path = o.file ?? this.cardsPath();
			const f = this.app.vault.getAbstractFileByPath(path);
			if (!(f instanceof TFile)) return;
			await this.changeCards((old) => {
				const r = removeFromCards(old, o.id);
				if (r === null) return old;
				before = old;
				after = r;
				return r;
			}, path);
			if (!before) {
				new Notice(`Could not find "${name}" in ${path}.`);
				return;
			}
			// Only when nothing else changed in the file since. A card note stays, with its properties.
			undo = () => this.changeCards((cur) => (cur === after ? before : cur), path);
		}
		for (const v of this.views()) v.dropGone(new Set(this.obsiAll.map((x) => x.id)));
		this.undoNotice(`Deleted "${name}".`, undo);
	}

	/** A notice that says what just happened, with Undo after it. It stays 8 seconds. */
	undoNotice(text: string, undo: () => unknown) {
		const frag = createFragment((d) => {
			d.appendText(`${text} `);
			const a = d.createEl("a", { text: "Undo", href: "#" });
			a.addEventListener("click", (e) => {
				e.preventDefault();
				note.hide();
				void undo();
			});
		});
		const note = new Notice(frag, 8000);
	}

	/** A cloze line: "{{c1::Paris}} is the capital of France." */
	/** Where a new word is saved, for the Add a card window. */
	wordsGoTo(): string {
		return this.syncFolders.length ? "to your words in the Obsi apps" : `to ${this.cardsPath()}`;
	}

	/**
	 * Saves a word the way the apps do: into this plugin's own vocabulary file in each app's Sync folder.
	 * With no Obsi app in the vault, it goes into Cards.md as "word :: meaning".
	 */
	async addWord(word: string, meaning: string): Promise<boolean> {
		if (this.obsiAll.some((o) => o.kind === "word" && o.word.toLowerCase() === word.toLowerCase())) {
			new Notice(`"${word}" is saved already.`);
			return false;
		}
		if (!this.syncFolders.length) return this.addCardLine(word, meaning || "?");
		const now = Date.now();
		const device = this.syncDevice();
		const data = newWord(word, meaning, now);
		this.added.push(word);
		const put = { [word.trim().toLowerCase()]: { at: now, data } };
		for (const dir of this.syncFolders) await this.writeFile(`${dir}/vocabulary-${device}.json`, (old) => putInSyncFile(old, device, put, now));
		// Its own file is not watched, so read again now.
		await this.loadObsi();
		return true;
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
		if (tell) this.undoNotice(`Not writing about "${path}" now. Progress is kept.`, () => this.addFolder(path));
		this.foldersChanged(tell);
	}

	/** Settings draws again only when the change came from outside it. */
	private foldersChanged(redrawSettings: boolean) {
		this.updateStatus();
		this.syncTopicsSoon();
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
			else this.undoNotice(`"${file.basename}" is not a topic now. Its progress is kept.`, () => this.addTopic(file));
			this.updateStatus();
			this.syncTopicsSoon();
			for (const v of this.views()) v.refresh();
		}, 300);
	}

	/** How a thing stood before a grade, to put it back when you change AI's pick. */
	gradeBefore(t: Topic): GradeBefore {
		return { card: this.data.cards[t.id], wroteAt: this.data.wroteAt[t.id] };
	}

	/** Puts a thing back as it was before a grade. */
	undoGrade(t: Topic, b: GradeBefore) {
		if (b.card) this.data.cards[t.id] = b.card;
		else delete this.data.cards[t.id];
		if (b.wroteAt === undefined) delete this.data.wroteAt[t.id];
		else this.data.wroteAt[t.id] = b.wroteAt;
		this.saveSoon();
	}

	/** Schedules the thing after a grade, by the apps' rules. Returns the days until it is due (a part of a day for minutes). */
	grade(t: Topic, kind: string, g: Grade): number {
		const now = Date.now();
		const card = this.data.cards[t.id];
		const next = answer(card, this.sharedId(t), g, now);
		// Almost (from Check my words) is a use that was off: it comes back tomorrow, not in weeks, also for
		// a word you knew well.
		if (g === 2 && next.due > now + DAY) next.due = now + DAY;
		next.recent = remember(card?.recent ?? [], kind);
		this.data.cards[t.id] = next;
		// Against the topic's id, the key the Fuzzy label reads: an app item with no note clears too.
		markWritten(this.data.wroteAt, t.id, now);
		// A card note, or a topic note that has a "last" property: "last" is the day you last answered it.
		const note = t.obsi?.file ? this.app.vault.getAbstractFileByPath(t.obsi.file) : t.file && t.file.extension === "md" && this.app.metadataCache.getFileCache(t.file)?.frontmatter && "last" in (this.app.metadataCache.getFileCache(t.file)?.frontmatter ?? {}) ? t.file : null;
		if (note instanceof TFile)
			this.app.fileManager
				.processFrontMatter(note, (fm: Record<string, unknown>) => {
					fm.last = moment(now).format("YYYY-MM-DD");
				})
				.catch((e: unknown) => {
					console.error("Spaced Writing: could not set last in", note.path, e);
					new Notice(`Could not set "last" in ${note.path}: ${e instanceof Error ? e.message : String(e)}`);
				});
		this.data.days = addDay(this.data.days, now);
		if (this.settings.obsiSync === "both") {
			const o = t.obsi;
			if (o && (o.data || o.kind === "highlight")) void this.tellApps(o, next, g >= 3, now);
			else if (t.file) this.syncTopicsSoon(1000);
		}
		this.saveSoon();
		this.updateStatus();
		return (next.due - now) / DAY;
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

	/** Makes "Spaced Writing example.md" from your tag and settings, and opens it. An old one is opened, not changed. */
	async makeExample() {
		const path = `${EXAMPLE_NOTE}.md`;
		let file = this.app.vault.getAbstractFileByPath(path);
		const had = file instanceof TFile;
		try {
			if (!had) file = await this.app.vault.create(path, exampleNote(this.tagName(), this.settings.splitHeadings));
		} catch (e) {
			new Notice("Could not make the example note: " + (e instanceof Error ? e.message : String(e)));
			return;
		}
		if (!(file instanceof TFile)) return;
		await this.app.workspace.getLeaf("tab").openFile(file);
		new Notice(had ? "The example note was already there. It is open now." : "Made the example note. It is open now. Delete it any time.");
	}

	/**
	 * Makes a Templater template for topic notes in your templates folder, and opens it. An old one is
	 * opened, not changed. Notes made from it get your tag, and empty headings when notes are split.
	 */
	async makeTemplate() {
		const folder = templateFolders(this.app)[0] ?? "Templates";
		const path = `${folder}/Spaced Writing topic.md`;
		let file = this.app.vault.getAbstractFileByPath(path);
		const had = file instanceof TFile;
		try {
			if (!had) {
				await ensureFolder(this.app, folder);
				file = await this.app.vault.create(path, templateNote(this.tagName(), this.settings.splitHeadings));
			}
			if (!this.settings.newTemplate.trim()) {
				this.settings.newTemplate = path;
				await this.saveNow();
			}
		} catch (e) {
			new Notice("Could not make the template: " + (e instanceof Error ? e.message : String(e)));
			return;
		}
		if (!(file instanceof TFile)) return;
		await this.app.workspace.getLeaf("tab").openFile(file);
		const use = hasTemplater(this.app)
			? 'To use it: run "Templater: Create new note from template" and pick "Spaced Writing topic".'
			: "Templater is not on in this vault. Install it to use the template. Without it, the <% %> parts stay as text.";
		new Notice(`${had ? "The template was already there. It is open now." : `Made ${path}.`} ${use}`, 10000);
	}

	/** The template New topic note uses: the one in Settings, else the one Make a Templater template makes. Null: none. */
	newNoteTemplate(): TFile | null {
		const path = this.settings.newTemplate.trim() || `${templateFolders(this.app)[0] ?? "Templates"}/Spaced Writing topic.md`;
		const f = this.app.vault.getAbstractFileByPath(normalizePath(path));
		return f instanceof TFile ? f : null;
	}

	/** Asks for a name, then makes a topic note from your template. */
	openNewTopic() {
		new NewTopicModal(this).open();
	}

	/**
	 * Makes a topic note named [name] from the template, where Obsidian puts new notes, and opens it.
	 * Templater runs the template when it is on. The note always gets your tag.
	 */
	async newTopicNote(name: string, emoji = "") {
		const template = this.newNoteTemplate();
		const parent = this.app.fileManager.getNewFileParent(this.app.workspace.getActiveFile()?.path ?? "");
		const base = safeName(name);
		const at = (n: number) => normalizePath(`${parent.isRoot() ? "" : parent.path + "/"}${base}${n > 1 ? " " + n : ""}.md`);
		let n = 1;
		while (this.app.vault.getAbstractFileByPath(at(n))) n++;
		const title = at(n).split("/").pop()!.replace(/\.md$/, "");
		let file: TFile | null = null;
		try {
			const tp = (
				this.app as unknown as {
					plugins?: { plugins?: Record<string, { templater?: { create_new_note_from_template?: (t: TFile, f: unknown, name: string, open: boolean) => Promise<TFile | undefined> } }> };
				}
			).plugins?.plugins?.["templater-obsidian"]?.templater;
			if (template && hasTemplater(this.app) && tp?.create_new_note_from_template) {
				file = (await tp.create_new_note_from_template(template, parent, title, false)) ?? null;
			}
			if (!file) {
				const text = template ? fillTemplate(await this.app.vault.read(template), title, moment().format("YYYY-MM-DD"), moment().format("HH:mm")) : "";
				file = await this.app.vault.create(at(n), text);
			}
			// The tag, when the template did not give it.
			const tag = this.tagName();
			await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
				const raw = fm.tags;
				const list = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? raw.split(/[,\s]+/).filter(Boolean) : [];
				if (!list.some((x) => x.replace(/^#/, "").toLowerCase() === tag)) fm.tags = [...list, tag];
				if (emoji) fm.emoji = emoji;
			});
		} catch (e) {
			new Notice("Could not make the note: " + (e instanceof Error ? e.message : String(e)));
			return;
		}
		await this.app.workspace.getLeaf("tab").openFile(file);
		new Notice(`Made "${file.basename}". It is a topic now.`);
	}

	private emojis: Emoji[] | null = null;

	/**
	 * The emoji to pick from. The full list is got once from jsDelivr and kept in the plugin's folder
	 * (emoji.json). Without it, or with "Find emoji online" off, a short built-in list.
	 */
	async emojiList(): Promise<Emoji[]> {
		if (this.emojis) return this.emojis;
		const ad = this.app.vault.adapter;
		const cache = normalizePath(`${this.manifest.dir ?? ""}/emoji.json`);
		try {
			if (await ad.exists(cache)) {
				const list = parseEmojibase(await ad.read(cache));
				if (list.length > 500) return (this.emojis = list);
			}
		} catch {
			// No copy kept yet.
		}
		if (!this.settings.emojiOnline) return BUILT_IN;
		try {
			const r = await Promise.race([requestUrl({ url: EMOJI_URL, throw: false }), sleep(8000).then(() => null)]);
			const list = r && r.status === 200 ? parseEmojibase(r.text) : [];
			if (r && list.length > 500) {
				await ad.write(cache, r.text).catch(() => undefined);
				return (this.emojis = list);
			}
		} catch {
			// No network: the built-in list.
		}
		return BUILT_IN;
	}

	/**
	 * Opens the emoji picker for a note. Templates can call it too:
	 * app.plugins.plugins["spaced-writing"].openEmojiPicker(tp.config.target_file). A note still named
	 * "Untitled" starts with an empty search.
	 */
	openEmojiPicker(file: TFile) {
		const name = topicName(file.basename, this.app.metadataCache.getFileCache(file)?.headings ?? []);
		new EmojiModal(this, file, /^untitled( \d+)?$/i.test(name) ? "" : name).open();
	}

	/** The note's emoji property, or "". */
	noteEmoji(file: TFile): string {
		const e = this.app.metadataCache.getFileCache(file)?.frontmatter?.emoji as unknown;
		return typeof e === "string" ? e.trim() : "";
	}

	/** Sets the note's emoji property. "" takes it off. The list shows it at once. */
	async setEmoji(file: TFile, emoji: string) {
		await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			if (emoji) fm.emoji = emoji;
			else delete fm.emoji;
		});
	}

	async openWhatsNew(since = "") {
		const ws = this.app.workspace;
		const leaf = ws.getLeavesOfType(WHATS_NEW_VIEW)[0] ?? ws.getLeaf("tab");
		await leaf.setViewState({ type: WHATS_NEW_VIEW, active: true, state: { since } });
		await ws.revealLeaf(leaf);
		// The keyboard on the page, so the arrow keys scroll it and Sidebar Jump's keys work there. Again a moment
		// later: when Settings (a window of its own) closes, the keyboard comes back to this window on nothing.
		ws.setActiveLeaf(leaf, { focus: true });
		window.setTimeout(() => {
			if (!focusLost() || ws.getLeavesOfType(WHATS_NEW_VIEW)[0] !== leaf) return;
			const page = leaf.view.containerEl.querySelector<HTMLElement>(".view-content") ?? leaf.view.containerEl;
			page.tabIndex = -1;
			page.focus({ preventScroll: true });
		}, 400);
	}

	private whatsNewAfterUpdate(fresh: boolean) {
		const now = this.manifest.version;
		const was = this.data.seenVersion;
		this.data.seenVersion = now;
		this.saveSoon();
		if (!fresh && was && was !== now && this.settings.showWhatsNew && compareVersions(now, was) > 0) void this.openWhatsNew(was);
	}

	private views(): SessionView[] {
		return this.app.workspace
			.getLeavesOfType(VIEW_TYPE)
			.map((l) => l.view)
			.filter((v): v is SessionView => v instanceof SessionView);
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

	openAiSetup(which: "ai" | "deep" = "ai") {
		new AiSetupModal(this, which).open();
	}

	useAi(t: AiTarget, which: "ai" | "deep" = "ai") {
		if (which === "deep") this.settings.deep = { ...this.settings.deep, ...t, on: true };
		else this.settings.ai = { ...this.settings.ai, ...t, on: true };
		void this.saveNow();
		this.settingTab.update();
	}

	/** The heavy AI off, and its key deleted. Word notes use the main AI then. */
	forgetDeep() {
		this.settings.deep = { ...this.settings.deep, on: false, app: "" };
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
		this.statusEl.setAttrs({ "aria-label": "Start writing", "data-tooltip-position": "top" });
		this.registerDomEvent(this.statusEl, "click", () => void this.startSession());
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
	}
}
