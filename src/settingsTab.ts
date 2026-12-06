import { Notice, PluginSettingTab, type App, type SettingDefinition, type SettingDefinitionItem } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { applySuggested, keyText, SUGGESTED } from "./keys";
import { KINDS } from "./prompts";
import { PROVIDERS } from "./settings";
import { plural } from "./text";
import { inFolders, topicFiles } from "./vaultParts";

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
						type: "page",
						name: "Topics",
						desc: "Which notes you write about, and how many at a time.",
						displayValue: () => `#${this.plugin.tagName()}${s.folders.length ? " + " + plural(s.folders.length, "folder") : ""} · ${plural(s.sessionSize, "topic")} a session`,
						items: [
							{
								type: "group",
								items: [
									{
										name: "Topic tag",
										desc: "Notes with this tag are topics. A tag inside it counts too, like #write/history.",
										control: {
											type: "text",
											key: "tag",
											placeholder: "write",
											validate: (v: string) => (v.trim().replace(/^#+/, "") && !/\s/.test(v.trim()) ? undefined : "One word, with no spaces."),
										},
									},
								],
							},
							{
								type: "list",
								heading: "Folders",
								emptyState: "No folders yet. Every note in a folder you add is a topic.",
								addItem: { name: "Add a folder", action: () => this.plugin.openAdd(true) },
								onDelete: (i: number) => void this.plugin.removeFolder(s.folders[i]),
								items: s.folders.map((f) => ({
									name: f,
									desc: plural(topicFiles(this.app, s).filter((t) => inFolders(t.path, [f])).length, "note"),
								})),
							},
							{
								type: "group",
								items: [
									slider("Topics a session", "Topics due first, the most overdue first. Then new topics. Keep it small: 3 topics is about 5 minutes.", "sessionSize", 1, 10),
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
						name: "Scheduling",
						desc: "How often a topic comes back.",
						displayValue: () => `${s.retention}% recall`,
						items: [
							{
								type: "group",
								items: [
									slider("Wanted recall", "Higher: topics come back sooner and more often. 90% suits most people.", "retention", 80, 97),
									{
										name: "Longest gap",
										desc: "The most days between two reviews of a topic.",
										control: { type: "number", key: "maxDays", min: 7, max: 3650, step: 1, validate: (v: number) => (v >= 7 && v <= 3650 ? undefined : "7 to 3650 days.") },
									},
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
				visible: () => this.plugin.obsiAll.length > 0,
				items: [
					{
						type: "page",
						name: "Obsi apps",
						desc: "Words, cards and quotes you saved in ObsiRead, ObsiTube, ObsiLearn and Obsi Bible.",
						visible: () => this.plugin.obsiAll.length > 0,
						displayValue: () => (s.obsiPerSession ? `${plural(this.plugin.obsiItems().length, "item")} · ${s.obsiPerSession} a session` : "Off"),
						items: [
							{
								type: "group",
								items: [
									slider("A session", "How many words, cards and quotes come in each session, after your topic notes. 0: none.", "obsiPerSession", 0, 10),
									{ ...toggle("Words", `${plural(obsiCount("word"), "word")} from the apps' vocabulary. You write with the word, not only say what it means.`, "obsiWords"), visible: () => obsiCount("word") > 0 },
									{ ...toggle("Cards and quotes", `${plural(obsiCount("card") + obsiCount("quote"), "card")} and quotes, from the apps and ${this.plugin.obsiFolder || "Obsi"}/Cards.md.`, "obsiCards"), visible: () => obsiCount("card") + obsiCount("quote") > 0 },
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
