import { normalizePath, Notice, PluginSettingTab, TFolder, getAllTags, type App, type SettingDefinition, type SettingDefinitionItem } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { applySuggested, keyText, SUGGESTED } from "./keys";
import { KINDS } from "./prompts";
import { cleanTags, PROVIDERS, SHOW_KINDS } from "./settings";
import { pillRow } from "./pills";
import { plural } from "./text";
import { inFolders } from "./vaultParts";
import { WordsModal } from "./wordsModal";

type Obj = Record<string, unknown>;

export class SpacedWritingSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: SpacedWritingPlugin,
	) {
		super(app, plugin);
	}

	// Keys like "ai.auto" reach inside the settings.
	getControlValue(key: string): unknown {
		return key.split(".").reduce<unknown>((o, k) => (o as Obj | undefined)?.[k], this.plugin.settings);
	}

	async setControlValue(key: string, value: unknown) {
		const parts = key.split(".");
		let o = this.plugin.settings as unknown as Obj;
		for (const p of parts.slice(0, -1)) o = o[p] as Obj;
		o[parts[parts.length - 1]] = value;
		await this.plugin.saveNow();
		this.plugin.settingChanged(key);
	}

	private async setTags(tags: string[]) {
		this.plugin.settings.tags = cleanTags(tags);
		await this.plugin.saveNow();
		this.plugin.settingChanged("tags");
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const s = this.plugin.settings;
		const ai = this.plugin.ai;
		const toggle = (name: string, desc: string, key: string): SettingDefinition => ({ name, desc, control: { type: "toggle", key } });
		const slider = (name: string, desc: string, key: string, min: number, max: number, step = 1): SettingDefinition => ({ name, desc, control: { type: "slider", key, min, max, step } });
		const obsiCount = (kind: string) => this.plugin.obsiAll.filter((o) => o.kind === kind).length;
		const kindsOn = () => KINDS.filter((k) => s.kinds[k.id] !== false).length + s.customPrompts.split("\n").filter((l) => l.trim()).length;

		return [
			{
				type: "group",
				items: [
					{
						name: "Start writing",
						desc: (() => {
							const c = this.plugin.counts();
							return c.total ? `${c.due} due now, ${c.fresh} not written about yet.` : `No topics yet. Add #${this.plugin.tagName()} to a note.`;
						})(),
						action: () => void this.plugin.startSession(),
					},
					{ name: "What's new", desc: "What changed in each version.", action: () => void this.plugin.openWhatsNew() },
				],
			},
			{
				type: "group",
				items: [
					{
						name: "How it works",
						desc: "Simple: a list of things in the side bar. You write about them in your own note, then click each one to check it. Guided: a different question for each, put in your note for you.",
						control: { type: "dropdown", key: "style", options: { simple: "Simple", guided: "Guided" } },
					},
					{
						name: "Show",
						desc: "A few at a time: the sizes in Topics and Obsi apps, about 5 minutes. Everything due: all that is due or new. Everything: all of them, the due ones at the top.",
						control: { type: "dropdown", key: "show", options: { few: "A few at a time", due: "Everything due", all: "Everything" } },
					},
					{
						name: "Text size",
						desc: "How big the text in the side bar is: the list, and what opens under a row.",
						control: { type: "dropdown", key: "textSize", options: { small: "Small", medium: "Medium", large: "Large" } },
					},
					{
						type: "page",
						name: "Topics",
						desc: "Which notes you write about, and how many at a time.",
						displayValue: () => `${s.tags.map((t) => "#" + t).join(" ")}${s.folders.length ? " + " + plural(s.folders.length, "folder") : ""} · ${plural(s.sessionSize, "topic")} a session`,
						items: [
							{
								type: "group",
								items: [
									{
										name: "Tags",
										desc: "Notes with any of these tags are topics. A tag inside one counts too, like #write/history. A note you add gets the first one.",
										render: (setting) =>
											pillRow(this.app, setting, {
												values: () => s.tags,
												label: (t) => "#" + t,
												placeholder: "Add a tag",
												suggest: (q) => vaultTags(this.app, q),
												clean: (t) => {
													const x = t.trim().replace(/^#+/, "").toLowerCase();
													return x && !/\s/.test(x) ? x : null;
												},
												add: (t) => this.setTags([...s.tags, t]),
												// The last tag cannot go: with no tag, nothing would mark a topic.
												remove: (t) => (s.tags.length > 1 ? this.setTags(s.tags.filter((x) => x !== t)) : void new Notice("Keep at least one tag.")),
											}),
									},
									{
										name: "Folders",
										desc: "Every note in these folders is a topic.",
										render: (setting) =>
											pillRow(this.app, setting, {
												values: () => s.folders,
												icon: "folder",
												placeholder: "Add a folder",
												suggest: (q) => vaultFolders(this.plugin, q),
												clean: (f) => {
													const path = normalizePath(f.trim());
													if (this.app.vault.getAbstractFileByPath(path) instanceof TFolder) return path;
													new Notice(`There is no folder "${path}".`);
													return null;
												},
												add: (f) => this.plugin.addFolder(f, false),
												remove: (f) => this.plugin.removeFolder(f, false),
											}),
									},
								],
							},
							{
								type: "group",
								items: [
									slider("Topics a session", "Topics due first, the most overdue first. Then new topics. Keep it small: 3 topics is about 5 minutes.", "sessionSize", 1, 10),
									toggle("Each heading is its own topic", "A note with two or more headings gives one topic for each heading. You write about one part at a time. Off: the whole note is one topic.", "splitHeadings"),
									toggle("Show the note after you write", "The note's text shows under your answer, so you can see what you missed. Off: only a link to open it.", "showNote"),
								],
							},
						],
					},
					{
						type: "page",
						name: "Prompts",
						visible: () => s.style === "guided",
						desc: "The ways a topic is asked. A different one each time.",
						displayValue: () => `${kindsOn()} on`,
						status: () => (kindsOn() ? null : "warning"),
						items: [
							{
								type: "group",
								heading: "Built in",
								items: KINDS.map((k) => toggle(k.name, k.text.replace("{topic}", "…").replace("{other}", "another topic"), "kinds." + k.id)),
							},
							{
								type: "group",
								heading: "Your own",
								items: [
									{
										name: "Your own prompts",
										desc: "One a line. {topic} is the topic. {other} is another topic. When all are off, Explain it is used.",
										control: { type: "textarea", key: "customPrompts", placeholder: "Teach {topic} in three steps.", rows: 4 },
									},
								],
							},
						],
					},
					{
						type: "page",
						name: "Where you write",
						visible: () => s.style === "guided",
						desc: "The note the questions go into. You write under each one, with your own headings.",
						displayValue: () => ({ open: "The open note", day: "One note a day", topic: "One note a topic" })[s.writeIn],
						items: [
							{
								type: "group",
								items: [
									{
										name: "Write in",
										desc: "The open note: the question goes in at the cursor. One note a day or a topic: the question goes at the end of that note. With no note open, today's note is used.",
										control: { type: "dropdown", key: "writeIn", options: { open: "The open note", day: "One note a day", topic: "One note a topic" } },
									},
									{
										name: "Folder",
										desc: "For a note a day or a topic. Notes in this folder never count as topics.",
										control: { type: "folder", key: "saveFolder", placeholder: "Writing" },
									},
									{
										name: "File name",
										desc: "The date as a moment.js format, like YYYY-MM-DD. To write in your daily notes, use the same folder and format as Daily notes.",
										control: { type: "text", key: "dayFormat", placeholder: "YYYY-MM-DD" },
										visible: () => s.writeIn !== "topic",
									},
								],
							},
						],
					},
					{
						type: "page",
						name: "What it shows",
						desc: "The kinds of things in the list.",
						displayValue: () => {
							const on = SHOW_KINDS.filter((k) => s.shows[k]).length;
							return on === SHOW_KINDS.length ? "All" : `${on} of ${SHOW_KINDS.length}`;
						},
						items: [
							{
								type: "group",
								items: [
									toggle("Ideas", "Your topic notes.", "shows.idea"),
									toggle("Pictures", "Topic notes that start with a picture.", "shows.picture"),
									{ ...toggle("Words", "Words from the apps' vocabulary.", "shows.word"), visible: () => obsiCount("word") > 0 },
									{ ...toggle("Cards", "Cards from the apps and Cards.md.", "shows.card"), visible: () => obsiCount("card") > 0 },
									{ ...toggle("Quotes", "Quotes from the apps and Cards.md.", "shows.quote"), visible: () => obsiCount("quote") > 0 },
									{ ...toggle("Highlights", "Highlights you picked to memorize in the apps.", "shows.highlight"), visible: () => obsiCount("highlight") > 0 },
								],
							},
						],
					},
					{
						type: "page",
						name: "Reminders",
						desc: "When to come back. The schedule is the same as in the Obsi apps.",
						displayValue: () => (s.remind ? "On" : "Off"),
						items: [
							{
								type: "group",
								items: [
									toggle("Remind me", "When the app opens, a short notice says how many topics are due.", "remind"),
									toggle("Show in the status bar", '"2 to write" at the bottom of the window. Computers only.', "statusBar"),
								],
							},
						],
					},
				],
			},
			{
				type: "group",
				items: [
					{
						type: "page",
						name: "Keys",
						desc: "Suggested keys for the two commands you use most.",
						displayValue: () => this.plugin.keyLabel("start-session") || "None",
						items: [
							{
								type: "group",
								items: [
									...SUGGESTED.map((a) => ({ name: a.what, desc: `Suggested: ${a.keys.map(keyText).join(", ")}. Now: ${this.plugin.keyLabel(a.id) || "no key"}.` })),
									{
										name: "Use suggested keys",
										desc: "Gives each command without a key its suggested key. A key another command uses is skipped. Change any key in Settings, Hotkeys.",
										action: () => void applySuggested(this.plugin).then((n) => {
											new Notice(n ? `Set ${plural(n, "key")}` : "Each command already has a key, or its key is in use.");
											this.update();
										}),
									},
									{ name: "In the side bar", desc: "After you check one, key 1 is wrong and key 2 is right." },
								],
							},
						],
					},
				],
			},
			{
				type: "group",
				items: [
					{
						type: "page",
						name: "Words",
						desc: "Learn new words by writing with them.",
						displayValue: () => plural(this.plugin.myWords().length, "word"),
						items: [
							{
								type: "group",
								items: [
									{ name: "My words", desc: "Every saved word, with your progress. Search them, change a meaning, or say you know one.", action: () => new WordsModal(this.plugin).open() },
									toggle("Suggest my words", 'While you write, a small box under a word shows your saved words that could go there. "teaching" shows "didactic". Tab puts it in. Every other key works as before.', "suggestWords"),
									toggle("Word details", "Look up the word type, how to say it, an example and synonyms for each word. Asks dictionaryapi.dev and Datamuse once a word, then keeps it on this device.", "wordDetails"),
								],
							},
						],
					},
				],
			},
			{
				type: "group",
				visible: () => this.plugin.obsiAll.length > 0 || !!this.plugin.obsiFolder,
				items: [
					{
						type: "page",
						name: "Obsi apps",
						desc: "Words, cards, quotes and highlights you saved in ObsiRead, ObsiTube, ObsiLearn and Obsi Bible.",
						visible: () => this.plugin.obsiAll.length > 0 || !!this.plugin.obsiFolder,
						displayValue: () => (s.obsiPerSession ? `${plural(this.plugin.obsiItems().length, "item")} · ${s.obsiPerSession} a session` : "Off"),
						items: [
							{
								type: "group",
								items: [
									slider("A session", "How many words, cards, quotes and highlights come in each session, after your topic notes. 0: none. Which kinds: What it shows.", "obsiPerSession", 0, 10),
									{
										name: "Share reviews with the apps",
										desc: `Both ways: what you check here counts in the apps too, and what you review in an app is not asked here too soon. Your topic notes go to the apps in ${this.plugin.obsiFolder || "Obsi"}/Spaced Writing. Spaced Writing writes only its own files. Read only: it uses the apps' schedule and writes nothing.`,
										control: { type: "dropdown", key: "obsiSync", options: { both: "Both ways", read: "Read only", off: "Off" } },
									},
									toggle("Words you know", "Also words marked Known in the apps.", "obsiKnown"),
									{ name: "Read them again", desc: "The apps' files are read when they change. This reads them now.", action: () => void this.plugin.loadObsi() },
								],
							},
						],
					},
				],
			},
			{
				type: "group",
				items: [
					{
						type: "page",
						name: "AI check",
						desc: "Optional. Suggests a grade and says what you missed. Off by default.",
						displayValue: () => (ai.usable() ? aiLabel(this.plugin) : s.ai.on ? "Not ready" : "Off"),
						status: () => (s.ai.on && !ai.usable() ? "warning" : null),
						items: [
							{
								type: "group",
								items: [
									{
										name: s.ai.app ? "Change the AI" : "Set up AI",
										desc: ai.lastError && s.ai.on ? "Last problem: " + ai.lastError : s.ai.app ? "Now: " + aiLabel(this.plugin) + "." : "Pick a model on this device, or a service with a key.",
										action: () => this.plugin.openAiSetup(),
									},
									{ ...toggle("Use AI", "Shows a Check with AI button after you write. It sends your answer and a short part of the note.", "ai.on"), visible: () => !!s.ai.app },
									{ ...toggle("Check by itself", "Ask AI as soon as you press Check. Off: only when you press Check with AI. The same answer is never sent twice.", "ai.auto"), visible: () => s.ai.on },
									{ ...toggle("Check my words: mark right ones", "When Check my words finds a saved word used right, it counts as right in your reviews. Writing with a word is the best practice.", "ai.markRight"), visible: () => s.ai.on },
									{ ...toggle("Check my words by itself", "When you finish a paragraph (a blank line under it) with a saved word in it, AI checks it. A notice shows only when a word is used wrong. Each paragraph is sent once.", "ai.autoWords"), visible: () => s.ai.on },
									{ ...toggle("Check my words: color them in my note", "After a check, the word in your note gets a green highlight when it is right and a red one when it is wrong. It uses Obsidian's own colored highlights (==🟢word==), so it changes your note. A new check changes the color.", "ai.colorWords"), visible: () => s.ai.on },
									{ ...toggle("Check my words: mark wrong ones", "When Check my words finds a saved word used wrong, it counts as wrong in your reviews, here and in the apps.", "ai.markWrong"), visible: () => s.ai.on },
									{
										name: "Delete saved word checks",
										desc: `${this.plugin.checksSize()} Go back to a paragraph you checked, and its results show again from these. Deleting them does not change your notes or your reviews.`,
										action: () => this.plugin.clearChecks(),
										visible: () => Object.keys(this.plugin.data.checked).length > 0,
									},
									{
										name: "Remove AI from this device",
										desc: "Turns AI off and deletes its key from the key store.",
										action: () => this.plugin.forgetAi(),
										visible: () => s.ai.on || !!ai.savedKey(),
									},
								],
							},
						],
					},
					toggle("Show what's new after an update", "Open the list of changes once after each update.", "showWhatsNew"),
				],
			},
		];
	}
}

/** "claude-haiku-5-5 on Anthropic", "llama3.2:3b in Ollama". */
export function aiLabel(plugin: SpacedWritingPlugin): string {
	const a = plugin.settings.ai;
	if (a.provider === "local" || a.provider === "network") return `${a.model} in ${a.app || "a model app"}`;
	return `${a.model} on ${a.app || PROVIDERS[a.provider].name}`;
}

/** The tags in the vault that have the typed text in them, the most used first. No "#". */
export function vaultTags(app: App, query: string): string[] {
	const counts = new Map<string, number>();
	for (const f of app.vault.getMarkdownFiles()) {
		const cache = app.metadataCache.getFileCache(f);
		if (!cache) continue;
		for (const t of new Set((getAllTags(cache) ?? []).map((x) => x.slice(1).toLowerCase()))) counts.set(t, (counts.get(t) ?? 0) + 1);
	}
	const q = query.replace(/^#+/, "").toLowerCase();
	return [...counts.entries()]
		.filter(([t]) => t.includes(q))
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(([t]) => t);
}

/** The folders with notes in them that have the typed text in their path. Not the Obsi apps' folder. */
export function vaultFolders(plugin: SpacedWritingPlugin, query: string): string[] {
	const q = query.toLowerCase();
	const skip = [plugin.obsiFolder, plugin.settings.saveFolder].filter((f) => f.trim());
	const notes = plugin.app.vault.getMarkdownFiles();
	return plugin.app.vault
		.getAllLoadedFiles()
		.filter((f): f is TFolder => f instanceof TFolder && !f.isRoot() && !f.path.startsWith(".") && f.path.toLowerCase().includes(q))
		.filter((f) => !skip.includes(f.path) && !inFolders(f.path, skip) && notes.some((n) => inFolders(n.path, [f.path])))
		.map((f) => f.path)
		.sort((a, b) => a.localeCompare(b));
}
