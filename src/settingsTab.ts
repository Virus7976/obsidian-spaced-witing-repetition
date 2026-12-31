import {
	normalizePath,
	Notice,
	PluginSettingTab,
	TFolder,
	getAllTags,
	type App,
	type SettingDefinition,
	type SettingDefinitionGroup,
	type SettingDefinitionItem,
	type SettingDefinitionPage,
	type SettingGroupItem,
} from "obsidian";
import type SpacedWritingPlugin from "./main";
import { memberDesc, otherMembers } from "./obsiFamily";
import { applySuggested, keyText, SUGGESTED } from "./keys";
import { KINDS } from "./prompts";
import { cleanTags, PROVIDERS, SERVICES } from "./settings";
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

	/** The heavy AI's last test, in plain words. */
	private deepNote = "";

	/** Tries the heavy AI as set on its page. Turns it on only when it answers. */
	private async testDeep() {
		const d = this.plugin.settings.deep;
		const p = PROVIDERS[d.provider];
		const key = p?.key ? this.plugin.ai.savedKey(d.keyName) : "";
		if (p?.key && !key) this.deepNote = "Pick or add a key first.";
		else if (!d.model.trim()) this.deepNote = "Type a model name first.";
		else {
			this.deepNote = `Checking ${d.model}…`;
			this.update();
			const problem = await this.plugin.ai.check({ provider: d.provider, app: p.name, baseUrl: d.baseUrl, model: d.model }, key);
			if (problem) this.deepNote = problem;
			else {
				this.deepNote = `It works. Word notes use ${d.model} on ${p.name}.`;
				this.plugin.settings.deep = { ...d, app: p.name, on: true };
				await this.plugin.saveNow();
			}
		}
		this.update();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const s = this.plugin.settings;
		const ai = this.plugin.ai;
		const toggle = (name: string, desc: string, key: string): SettingDefinition => ({ name, desc, control: { type: "toggle", key } });
		const slider = (name: string, desc: string, key: string, min: number, max: number, step = 1): SettingDefinition => ({
			name,
			desc,
			control: { type: "slider", key, min, max, step },
		});
		// The Obsi apps' words and settings show only when their files are in this vault. The family list always shows.
		const hasObsi = () => this.plugin.obsiAll.length > 0 || !!this.plugin.obsiFolder;
		const obsiCount = (kind: string) => this.plugin.obsiAll.filter((o) => o.kind === kind).length;
		const kindsOn = () => KINDS.filter((k) => s.kinds[k.id] !== false).length + s.customPrompts.split("\n").filter((l) => l.trim()).length;

		const tag = () => "#" + this.plugin.tagName();
		const page = (name: string, desc: string, displayValue: () => string, items: SettingDefinitionItem[], visible?: () => boolean): SettingDefinitionPage => ({
			type: "page",
			name,
			desc,
			displayValue,
			items,
			...(visible ? { visible } : {}),
		});
		const group = (heading: string, items: SettingGroupItem[], visible?: () => boolean): SettingDefinitionGroup => ({
			type: "group",
			...(heading ? { heading } : {}),
			items,
			...(visible ? { visible } : {}),
		});
		const aiOn = () => s.ai.on;

		return [
			// A short guide, at the top: the four steps, with Start writing as step 2.
			group("", [
				page("Getting started", "How to use it, in four steps. Make an example note or a template.", () => "", [
					group("How to use it", [
						{
							name: "1. Pick what to learn",
							desc: `Add ${tag()} to a note. Each heading in the note becomes its own topic, so a big subject is learned one part at a time.`,
						},
						{
							name: "2. Start writing",
							desc: (() => {
								const c = this.plugin.counts();
								const now = c.total ? `Now: ${c.due} due, ${c.fresh} new.` : `No topics yet: add ${tag()} to a note first.`;
								return `Click here, or the pen icon on the left. The side bar lists what to write about. ${now}`;
							})(),
							action: () => void this.plugin.startSession(),
						},
						{
							name: "3. Write what you remember",
							desc:
								s.style === "guided"
									? "A question goes into your note. Write your answer under it, in your own words. Do not look first."
									: 'In any note, write the topic\'s name as a heading, then explain it in your own words. Do not look first. "Add a heading for the next one" puts the heading in for you.',
						},
						{
							name: "4. Check it",
							desc: "Click the topic in the side bar. It shows what your note really says, and AI says what you missed, if it is on. Click Right or Wrong. It comes back just before you would forget it.",
						},
					]),
					group("Start a note", [
						{
							name: "Make an example note",
							desc: `Makes "Spaced Writing example.md": a short note about the heart, set up the way your settings work now, to show how a topic note is written. Delete it any time.`,
							action: () => void this.plugin.makeExample(),
						},
						{
							name: "Make a Templater template",
							desc: `Makes "Spaced Writing topic.md" in your templates folder. A note made from it gets ${tag()}${s.splitHeadings ? ", and empty headings for its parts" : ""}. Use it with Templater: Create new note from template.`,
							action: () => void this.plugin.makeTemplate(),
						},
					]),
				]),
				{
					name: "Start writing",
					desc: (() => {
						const c = this.plugin.counts();
						return c.total ? `${c.due} due now, ${c.fresh} not written about yet.` : `No topics yet. Add ${tag()} to a note.`;
					})(),
					action: () => void this.plugin.startSession(),
				},
			]),
			group("", [
				page(
					"Topics",
					"Which notes you learn from, and how a note is split up.",
					() => `${s.tags.map((x) => "#" + x).join(" ")}${s.folders.length ? " + " + plural(s.folders.length, "folder") : ""}`,
					[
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
						group("New topic notes", [
							{
								name: "Template",
								desc: "The plus button in the side bar makes a topic note from this template. Templater runs it when it is on. Empty: the template Getting started makes, when it is there.",
								control: { type: "file", key: "newTemplate", placeholder: "Templates/Spaced Writing topic.md", filter: (f) => f.extension === "md" },
							},
						]),
						group("Parts", [
							toggle(
								"Each heading is its own topic",
								"A note with two or more headings gives one topic for each heading. You write about one part at a time. Off: the whole note is one topic.",
								"splitHeadings",
							),
						]),
						group("What shows in the list", [
							toggle("Ideas", "Your topic notes.", "shows.idea"),
							toggle("Pictures", "Topic notes that start with a picture.", "shows.picture"),
							{
								...toggle("Words", "Words from the apps' vocabulary.", "shows.word"),
								visible: () => obsiCount("word") > 0,
							},
							{
								...toggle("Quotes", "Quotes from the apps and Cards.md.", "shows.quote"),
								visible: () => obsiCount("quote") > 0,
							},
							{
								...toggle("Highlights", "Highlights you picked to memorize in the apps.", "shows.highlight"),
								visible: () => obsiCount("highlight") > 0,
							},
						]),
					],
				),
				page(
					"Writing",
					"How the list works, how much is in it, and how it looks.",
					() => `${s.style === "guided" ? "Guided" : "Simple"} · ${{ few: plural(s.sessionSize, "topic") + " a session", due: "Everything due", all: "Everything" }[s.show]}`,
					[
						group("The list", [
							{
								name: "How it works",
								desc: "Simple: a list of things in the side bar. You write about them in your own note, then click each one to check it. Guided: a different question for each, put in your note for you.",
								control: {
									type: "dropdown",
									key: "style",
									options: { simple: "Simple", guided: "Guided" },
								},
							},
							{
								name: "Show",
								desc: "A few at a time: about 5 minutes. Everything due: all that is due or new. Everything: all of them, the due ones at the top.",
								control: {
									type: "dropdown",
									key: "show",
									options: {
										few: "A few at a time",
										due: "Everything due",
										all: "Everything",
									},
								},
							},
							{
								...slider("Topics a session", "For A few at a time. Topics due first, the most overdue first. Then new topics. 3 topics is about 5 minutes.", "sessionSize", 1, 10),
								visible: () => s.show === "few",
							},
						]),
						group("When you check", [
							toggle("Show the note after you write", "The note's text shows under your answer, so you can see what you missed. Off: only a link to open it.", "showNote"),
							{
								name: "After you grade",
								desc: "Auto: a topic you checked from your writing stays open, so you can read the result. A word or card you review in the side bar closes, and the next one opens. Next one: always open the next one. Keep open: it stays open until you open another. Close: it closes.",
								control: {
									type: "dropdown",
									key: "afterGrade",
									options: { auto: "Auto", next: "Next one", open: "Keep open", close: "Close" },
								},
							},
						]),
						group("Order", [
							toggle("Topic under the cursor on top", "For the Due first sort. The topic whose heading the cursor is under goes to the top of the list, and stays there until you go to another topic's heading. Off: the list does not follow the cursor.", "listFollow"),
							{
								name: "On top while you write",
								desc: "For the Due first sort. Next word: the next one you have not written is always the top row, so it changes to a new one as you write; the words you used in this section come right under it, with their results. Words of this section: the words you used in this section stay on top, in the order you wrote them.",
								control: {
									type: "dropdown",
									key: "listTop",
									options: { next: "Next word", section: "Words of this section" },
								},
							},
							toggle("Write about a film", "One film or series you watched, with a question, at the top of each new list. Write about it with your words: you practice both. The films come from the Reel plugin and the ObsiTube app. With no film notes, nothing shows.", "filmPrompt"),
							toggle("Done ones go to the bottom", "For the Due first sort. A thing you graded or used goes to the bottom, so the next one is always near the top. Off: everything stays where it is.", "doneLast"),
						]),
						group("Look", [
							{
								name: "Note name in the list",
								desc: "For a note split into parts. Initials: \"CS: Chambers\". Hide: only \"Chambers\". Full: \"Circulatory System: Chambers\". An emoji property on the note (emoji: 🫀) is used in place of initials. Point at a row to read the full name.",
								control: {
									type: "dropdown",
									key: "noteName",
									options: { short: "Initials", none: "Hide", full: "Full" },
								},
							},
							{
								name: "Find emoji online",
								desc: "The emoji picker (in New topic note, and the command Pick an emoji for this note) gets the full emoji list from jsDelivr once, and asks Datamuse for words like the note name. Off: a short built-in list.",
								control: { type: "toggle", key: "emojiOnline" },
							},
							{
								name: "Text size",
								desc: "How big the text in the side bar is: the list, and what opens under a row.",
								control: {
									type: "dropdown",
									key: "textSize",
									options: { small: "Small", medium: "Medium", large: "Large" },
								},
							},
						]),
						group(
							"Guided",
							[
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
													control: {
														type: "textarea",
														key: "customPrompts",
														placeholder: "Teach {topic} in three steps.",
														rows: 4,
													},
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
									displayValue: () =>
										({
											open: "The open note",
											day: "One note a day",
											topic: "One note a topic",
										})[s.writeIn],
									items: [
										{
											type: "group",
											items: [
												{
													name: "Write in",
													desc: "The open note: the question goes in at the cursor. One note a day or a topic: the question goes at the end of that note. With no note open, today's note is used.",
													control: {
														type: "dropdown",
														key: "writeIn",
														options: {
															open: "The open note",
															day: "One note a day",
															topic: "One note a topic",
														},
													},
												},
												{
													name: "Folder",
													desc: "For a note a day or a topic. Notes in this folder never count as topics.",
													control: {
														type: "folder",
														key: "saveFolder",
														placeholder: "Writing",
													},
												},
												{
													name: "File name",
													desc: "The date as a moment.js format, like YYYY-MM-DD. To write in your daily notes, use the same folder and format as Daily notes.",
													control: {
														type: "text",
														key: "dayFormat",
														placeholder: "YYYY-MM-DD",
													},
													visible: () => s.writeIn !== "topic",
												},
											],
										},
									],
								},
							],
							() => s.style === "guided",
						),
					],
				),
				page("Words", "Learn new words by writing with them.", () => plural(this.plugin.myWords().length, "word"), [
					group("", [
						{
							name: "My words",
							desc: "Every saved word, with your progress. Search them, change a meaning, or say you know one.",
							action: () => new WordsModal(this.plugin).open(),
						},
						toggle(
							"Suggest my words",
							'While you write, a small box under a word shows your saved words that could go there. "teaching" shows "didactic". Tab puts it in. Every other key works as before.',
							"suggestWords",
						),
						toggle(
							"Word details",
							"Look up the word type, how to say it, an example and synonyms for each word. Asks dictionaryapi.dev and Datamuse once a word, then keeps it on this device.",
							"wordDetails",
						),
					]),
					group(
						"Check my words",
						[
							{
								...toggle(
									"Check by itself",
									"When you finish a paragraph (a blank line under it) with a saved word in it, AI checks it. A notice shows only when a word is used wrong. Each paragraph is sent once.",
									"ai.autoWords",
								),
								visible: aiOn,
							},
							{
								...toggle(
									"Color them in my note",
									"After a check, the word in your note gets a green highlight when it is right and a red one when it is wrong. With Alt+K on writing about a topic, the wrong parts go red and the partly right parts yellow. It uses Obsidian's own colored highlights (==🟢word==), so it changes your note. A new check changes the color.",
									"ai.colorWords",
								),
								visible: aiOn,
							},
							{
								name: "What Alt+K checks",
								desc: "Under the heading: everything from the heading above the cursor to the next heading, your words and the topic. Paragraph: only the paragraph the cursor is in.",
								control: { type: "dropdown", key: "ai.checkScope", options: { section: "Everything under the heading", paragraph: "Only this paragraph" } },
								visible: aiOn,
							},
							{
								...toggle("Count right ones", "When Check my words finds a saved word used right, it counts as right in your reviews. Writing with a word is the best practice.", "ai.markRight"),
								visible: aiOn,
							},
							{
								...toggle("Count wrong ones", "When Check my words finds a saved word used wrong, it counts as wrong in your reviews, here and in the apps.", "ai.markWrong"),
								visible: aiOn,
							},
							{
								name: "Delete saved word checks",
								desc: `${this.plugin.checksSize()} Go back to a paragraph you checked, and its results show again from these. Deleting them does not change your notes or your reviews.`,
								action: () => this.plugin.clearChecks(),
								visible: () => Object.keys(this.plugin.data.checked).length > 0,
							},
						],
						() => aiOn() || Object.keys(this.plugin.data.checked).length > 0,
					),
				]),
				{
					type: "page",
					name: "AI check",
					desc: "Optional. Suggests a grade and says what you missed. Off by default.",
					displayValue: () => (ai.usable() ? aiLabel(this.plugin) : s.ai.on ? "Not ready" : "Off"),
					status: () => (s.ai.on && !ai.usable() ? "warning" : null),
					items: [
						group("", [
							{
								name: s.ai.app ? "Change the AI" : "Set up AI",
								desc: ai.lastError && s.ai.on ? "Last problem: " + ai.lastError : s.ai.app ? "Now: " + aiLabel(this.plugin) + "." : "Pick a model on this device, or a service with a key.",
								action: () => this.plugin.openAiSetup(),
							},
							{
								...toggle("Use AI", "Shows a Check with AI button after you write. It sends your answer and a short part of the note.", "ai.on"),
								visible: () => !!s.ai.app,
							},
							{
								...toggle("Let AI pick Right or Wrong", "When AI has checked your writing, its pick is given for you. The topic stays open, so you can read why. Click Change to give the other grade.", "ai.autoGrade"),
								visible: aiOn,
							},
							{
								...toggle("Check by itself", "Ask AI as soon as you press Check. Off: only when you press Check with AI. The same answer is never sent twice.", "ai.auto"),
								visible: aiOn,
							},
						]),
						group(
							"Word notes",
							[
								page(
									"Heavy AI",
									"Optional. A stronger model, like DeepSeek, that writes the word notes. Your main AI still does the quick checks.",
									() => (ai.deepUsable() ? s.deep.model : s.deep.on ? "Not ready" : "Off"),
									[
										group("", [
											{
												name: "Service",
												control: { type: "dropdown", key: "deep.provider", options: Object.fromEntries(SERVICES.map((p) => [p, PROVIDERS[p].name])) },
											},
											{
												name: "Address",
												desc: "The service's address, ending in /v1.",
												control: { type: "text", key: "deep.baseUrl", placeholder: "https://…/v1" },
												visible: () => s.deep.provider === "custom",
											},
											{
												name: "Key",
												desc: "Kept in Obsidian's key store on this device, never in your vault.",
												control: { type: "secret", key: "deep.keyName" },
											},
											{
												name: "Model",
												desc: PROVIDERS[s.deep.provider]?.model ? `Like ${PROVIDERS[s.deep.provider].model}.` : "",
												control: { type: "text", key: "deep.model", placeholder: PROVIDERS[s.deep.provider]?.model ?? "" },
											},
											{
												name: ai.deepUsable() ? "Test it again" : "Test and use it",
												desc: this.deepNote || (ai.deepUsable() ? `In use: ${s.deep.model} on ${s.deep.app || PROVIDERS[s.deep.provider].name}.` : "Sends one tiny message. It is used only when it answers."),
												action: () => void this.testDeep(),
											},
										]),
										group("", [
											{
												name: "How much it thinks for a word note",
												desc: "More thinking: better notes, slower, and costs more. Auto: the model decides.",
												control: {
													type: "dropdown",
													key: "deep.think",
													options: { auto: "Auto", none: "Off", low: "A little", high: "A lot", max: "As much as it can" },
												},
											},
											{
												name: "Use a model on this computer instead",
												desc: "Ollama or LM Studio, on this computer or in your home.",
												action: () => this.plugin.openAiSetup("deep"),
											},
											{
												name: "Remove the heavy AI",
												desc: "Turns it off. Word notes then use the main AI.",
												action: () => this.plugin.forgetDeep(),
												visible: () => s.deep.on,
											},
										]),
									],
								),
								{
									...toggle(
										"Make a note when I add a word",
										"When you save a new word, its word note is made, with one AI call. Only new notes. Off: nothing is made unless you click Make word notes.",
										"wordNotes",
									),
								},
								{
									name: "Make word notes",
									desc: "Shows which words get a note, and how, before anything is made. You pick. Each word is one AI call.",
									action: () => void this.plugin.openWordNotes(),
								},
								{
									name: "Word notes folder",
									desc: "Where word notes go.",
									control: { type: "text", key: "wordFolder", placeholder: "Words" },
								},
							],
							() => aiOn() || s.deep.on,
						),
						group(
							"",
							[
								{
									name: "Remove AI from this device",
									desc: "Turns AI off and deletes its key from the key store.",
									action: () => this.plugin.forgetAi(),
									visible: () => s.ai.on || !!ai.savedKey(),
								},
							],
							() => s.ai.on || !!ai.savedKey(),
						),
					],
				},
				{
					type: "page",
					name: "Obsi apps",
					desc: "Words, quotes and highlights you saved in ObsiRead, ObsiTube and ObsiLearn, and the rest of the Obsi family.",
					displayValue: () => (!hasObsi() ? "" : s.obsiPerSession ? `${plural(this.plugin.obsiItems().length, "item")} · ${s.obsiPerSession} a session` : "Off"),
					items: [
						{
							type: "group",
							visible: hasObsi,
							items: [
								slider("A session", "How many words, quotes and highlights come in each session, after your topic notes. 0: none. Which kinds: What it shows.", "obsiPerSession", 0, 10),
								{
									name: "Share reviews with the apps",
									desc: `Both ways: what you check here counts in the apps too, and what you review in an app is not asked here too soon. Your topic notes go to the apps in ${this.plugin.obsiFolder || "Obsi"}/Spaced Writing. Spaced Writing writes only its own files. Read only: it uses the apps' schedule and writes nothing.`,
									control: {
										type: "dropdown",
										key: "obsiSync",
										options: {
											both: "Both ways",
											read: "Read only",
											off: "Off",
										},
									},
								},
								toggle("Words you know", "Also words marked Known in the apps.", "obsiKnown"),
								{
									name: "Read them again",
									desc: "The apps' files are read when they change. This reads them now.",
									action: () => void this.plugin.loadObsi(),
								},
							],
						},
						{
							type: "group",
							heading: "Part of the Obsi family",
							items: otherMembers("spaced-writing").map((m): SettingDefinition => ({
								name: m.name,
								desc: memberDesc(m),
								render: (setting) => {
									setting.addButton((b) => b.setButtonText("Get it").onClick(() => window.open(m.url, "_blank")));
								},
							})),
						},
					],
				},
				page(
					"Reminders and keys",
					"When to come back, and keys for the commands you use most.",
					() => [s.remind ? "Reminders on" : "", this.plugin.keyLabel("start-session")].filter(Boolean).join(" · ") || "Off",
					[
						group("Reminders", [
							toggle("Remind me", "When the app opens, a short notice says how many topics are due.", "remind"),
							toggle("Show in the status bar", '"2 to write" at the bottom of the window. Computers only.', "statusBar"),
						]),
						group("Keys", [
							...SUGGESTED.map((a) => ({
								name: a.what,
								desc: `Suggested: ${a.keys.map(keyText).join(", ")}. Now: ${this.plugin.keyLabel(a.id) || "no key"}.`,
							})),
							{
								name: "Use suggested keys",
								desc: "Gives each command without a key its suggested key. A key another command uses is skipped. Change any key in Settings, Hotkeys.",
								action: () =>
									void applySuggested(this.plugin).then((n) => {
										new Notice(n ? `Set ${plural(n, "key")}.` : "Each command already has a key, or its key is in use.");
										this.update();
									}),
							},
							{
								name: "In the side bar",
								desc: "After you check one, key 1 is wrong and key 2 is right.",
							},
						]),
						group("Bug reports", [
							toggle(
								"Record note jumps",
								"When a note jumps to its top by itself, save what happened just before (commands, keys, focus) in jump-log.json in the plugin's folder. No note text is saved. Leave it off unless you report this bug.",
								"jumpLog",
							),
						]),
					],
				),
			]),
			group("", [
				{
					name: "What's new",
					desc: "What changed in each version.",
					action: () => {
						// Settings is a window of its own, over the app: close it, so the page is in front and has the keyboard.
						(this.app as App & { setting?: { close?: () => void } }).setting?.close?.();
						void this.plugin.openWhatsNew();
					},
				},
				toggle("Show what's new after an update", "Open the list of changes once after each update.", "showWhatsNew"),
			]),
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
