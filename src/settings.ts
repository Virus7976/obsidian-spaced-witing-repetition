import { upgradeCard, type CardState } from "./fsrs";
import type { OwnState } from "./share";
import { KINDS } from "./prompts";
import { cleanRecent } from "./recent";
import type { WordInfo } from "./words";
import type { WordCheck } from "./ai";
import type { FilmLog, FilmNow } from "./films";

/** Where AI runs: a service with a key, or a model app on this device or on your home network. */
export type AiProvider = "openrouter" | "anthropic" | "openai" | "gemini" | "groq" | "mistral" | "deepseek" | "xai" | "custom" | "local" | "network";

/** A second, stronger AI for heavy jobs: word notes. The light jobs stay on the main AI. */
export interface DeepSettings {
	on: boolean;
	provider: AiProvider;
	app: string;
	baseUrl: string;
	model: string;
	/** The name of its key in Obsidian's key store. */
	keyName: string;
	/** How much it thinks for a word note. Auto: as the model does by itself. */
	think: "auto" | "none" | "low" | "high" | "max";
}

export interface AiSettings {
	on: boolean;
	provider: AiProvider;
	/** The app or service name, for Settings to show. */
	app: string;
	baseUrl: string;
	model: string;
	/** The name of the key in Obsidian's key store. The key itself is never in data.json. */
	keyName: string;
	/** Ask AI by itself after each check, not only when you press the button. */
	auto: boolean;
	/** AI's grade is given for you. You can change it. */
	autoGrade: boolean;
	/** Check my words: a word used wrong counts as wrong in your reviews. */
	markWrong: boolean;
	/** Check my words: a word used right counts as right in your reviews. */
	markRight: boolean;
	/** Check my words by itself when you finish a paragraph with a saved word in it. */
	autoWords: boolean;
	/** Check my words: color the word in the note, green when right, red when wrong (Obsidian's own colored highlights). */
	colorWords: boolean;
	/** What Alt+K checks: everything under the heading above the cursor, or only the paragraph. */
	checkScope: "section" | "paragraph";
}

/** Where you write: the note you have open, one note a day, or one note a topic. */
export type WriteIn = "open" | "day" | "topic";

/** Simple: a plain list of things, you write in your own note. Guided: a question for each, put in your note. */
export type Style = "simple" | "guided";

/** Both: a word you check here counts in the apps too. Read: use the apps' schedule, write nothing. */
export type ObsiSync = "both" | "read" | "off";

/** What the list shows: a few at a time, everything due, or everything with the due ones first. */
export type Show = "few" | "due" | "all";

/** The kinds of things the list can show. */
export type ShowKind = "idea" | "picture" | "word" | "card" | "quote" | "highlight";
export const SHOW_KINDS: ShowKind[] = ["idea", "picture", "word", "card", "quote", "highlight"];

/** How the list is sorted, from the menu at the top of the panel. */
export type ListSort = "due" | "name" | "kind" | "answered";

export type AfterGrade = "auto" | "next" | "open" | "close";

export interface Settings {
	style: Style;
	show: Show;
	/** Notes with any of these tags are topics. No "#". The first one is put on a note you add. */
	tags: string[];
	/** Every note in these folders is a topic too. */
	folders: string[];
	/** Add a note or folder: the folders you added from last time, newest first. They come first next time. */
	addRecent: string[];
	/** Topics in one session. */
	sessionSize: number;
	/** The built-in prompt kinds that are on, by id. */
	kinds: Record<string, boolean>;
	/** Your own prompts, one a line. */
	customPrompts: string;
	/** Show the note's text after you write. */
	showNote: boolean;
	/** The template for New topic note. Empty: "Spaced Writing topic.md" in the templates folder, when it is there. */
	newTemplate: string;
	/** A note with two or more headings: each heading is its own topic. */
	splitHeadings: boolean;
	writeIn: WriteIn;
	/** The folder for "one note a day" and "one note a topic". */
	saveFolder: string;
	/** The file name for "one note per day", in moment.js format. */
	dayFormat: string;
	statusBar: boolean;
	/** Open the What's new tab once after an update. */
	showWhatsNew: boolean;
	/** Saves what happened when a note jumps to its top by itself, for a bug report. */
	jumpLog: boolean;
	/** A short notice on start when topics are due. */
	remind: boolean;
	/** Words, cards and quotes from the Obsi apps in one session. 0: none. */
	obsiPerSession: number;
	/** Which kinds show in the list. */
	shows: Record<ShowKind, boolean>;
	/** The list menu: one kind only ("" for all), the sort, its direction, and hide the ones answered. */
	listKind: string;
	/** Filter menu: only topics from notes with this tag ("bio"). Empty: any tag. */
	listTag: string;
	listSort: ListSort;
	listDesc: boolean;
	hideDone: boolean;
	/** The list menu: only the ones due now (and new ones), not the ones that come later. */
	dueOnly: boolean;
	/**
	 * After you grade a thing. Auto: a topic you checked from your writing stays open; a thing you review in
	 * the side bar closes, and the next one opens. Next: always the next one. Open: it stays open. Close: it closes.
	 */
	afterGrade: AfterGrade;
	/** The topic under the cursor goes to the top of the list (Due first sort). */
	listFollow: boolean;
	/** The ones you are done with go to the bottom of the list (Due first sort). Off: they stay where they are. */
	doneLast: boolean;
	/**
	 * Due first sort, while you write. Next: the next one you have not written goes on top, above the words you
	 * used in this section, so the top row changes as you write. Section: the words of this section go on top.
	 */
	listTop: "next" | "section";
	/** One film you watched (from Reel) at the top of each list, to write about with your words. */
	filmPrompt: boolean;
	/** Also words marked Known in the apps. */
	obsiKnown: boolean;
	/** Share word reviews with the apps: both ways, only read theirs, or not at all. */
	obsiSync: ObsiSync;
	/** While you write, show your saved words that could go where the word you typed is. */
	suggestWords: boolean;
	/** Look up more about each word: word type, how to say it, an example, synonyms. */
	wordDetails: boolean;
	/** The emoji picker gets the full emoji list and related words online. */
	emojiOnline: boolean;
	/** How big the text in the side bar is. */
	textSize: "small" | "medium" | "large";
	/** A part's row: the note's name in full ("Circulatory System: Chambers"), its initials ("CS: Chambers"), or hidden ("Chambers"). */
	noteName: "full" | "short" | "none";
	ai: AiSettings;
	/** The heavy AI. Off: word notes use the main AI. */
	deep: DeepSettings;
	/** Make a word note for each saved word that has none, by itself, on a computer. */
	wordNotes: boolean;
	/** Where word notes go. */
	wordFolder: string;
}

export const DEFAULT_SETTINGS: Settings = {
	style: "simple",
	show: "few",
	tags: ["write"],
	folders: [],
	addRecent: [],
	sessionSize: 3,
	kinds: Object.fromEntries(KINDS.map((k) => [k.id, true])),
	customPrompts: "",
	showNote: true,
	newTemplate: "",
	splitHeadings: true,
	writeIn: "open",
	saveFolder: "Writing",
	dayFormat: "YYYY-MM-DD",
	statusBar: true,
	showWhatsNew: true,
	jumpLog: false,
	remind: true,
	obsiPerSession: 1,
	shows: { idea: true, picture: true, word: true, card: true, quote: true, highlight: true },
	listKind: "",
	listTag: "",
	listSort: "due",
	listDesc: false,
	hideDone: false,
	dueOnly: false,
	afterGrade: "auto",
	listFollow: true,
	doneLast: true,
	listTop: "next",
	filmPrompt: true,
	obsiKnown: false,
	obsiSync: "both",
	suggestWords: true,
	wordDetails: true,
	emojiOnline: true,
	textSize: "medium",
	noteName: "short",
	ai: {
		on: false,
		provider: "openrouter",
		app: "",
		baseUrl: "https://openrouter.ai/api/v1",
		model: "google/gemini-2.5-flash-lite",
		keyName: "spaced-writing-ai",
		auto: false,
		autoGrade: true,
		checkScope: "section",
		markWrong: false,
		markRight: true,
		autoWords: false,
		colorWords: false,
	},
	deep: {
		on: false,
		provider: "deepseek",
		app: "",
		baseUrl: "https://api.deepseek.com/v1",
		model: "deepseek-flash",
		keyName: "spaced-writing-ai-deep",
		think: "auto",
	},
	wordNotes: false,
	wordFolder: "Words",
};

export interface Provider {
	name: string;
	url: string;
	/** A small, fast model that is enough for this short job. */
	model: string;
	key: boolean;
	/** Where to get a key. */
	keyPage?: string;
	/** How the key looks, to catch a key pasted into the wrong service. */
	keyHint?: RegExp;
	/** "anthropic" uses Anthropic's own way to ask. All others use the OpenAI way. */
	style?: "anthropic";
}

export const PROVIDERS: Record<AiProvider, Provider> = {
	openrouter: { name: "OpenRouter", url: "https://openrouter.ai/api/v1", model: "google/gemini-2.5-flash-lite", key: true, keyPage: "https://openrouter.ai/keys", keyHint: /^sk-or-/ },
	anthropic: {
		name: "Anthropic",
		url: "https://api.anthropic.com/v1",
		model: "claude-haiku-5-5",
		key: true,
		keyPage: "https://console.anthropic.com/settings/keys",
		keyHint: /^sk-ant-/,
		style: "anthropic",
	},
	openai: { name: "OpenAI", url: "https://api.openai.com/v1", model: "gpt-4.1-mini", key: true, keyPage: "https://platform.openai.com/api-keys", keyHint: /^sk-(?!or-|ant-)/ },
	gemini: {
		name: "Google Gemini",
		url: "https://generativelanguage.googleapis.com/v1beta/openai",
		model: "gemini-2.5-flash-lite",
		key: true,
		keyPage: "https://aistudio.google.com/apikey",
		keyHint: /^AIza/,
	},
	groq: { name: "Groq", url: "https://api.groq.com/openai/v1", model: "llama-3.1-8b-instant", key: true, keyPage: "https://console.groq.com/keys", keyHint: /^gsk_/ },
	mistral: { name: "Mistral", url: "https://api.mistral.ai/v1", model: "mistral-small-latest", key: true, keyPage: "https://console.mistral.ai/api-keys" },
	deepseek: { name: "DeepSeek", url: "https://api.deepseek.com/v1", model: "deepseek-flash", key: true, keyPage: "https://platform.deepseek.com/api_keys", keyHint: /^sk-/ },
	xai: { name: "xAI", url: "https://api.x.ai/v1", model: "grok-3-mini", key: true, keyPage: "https://console.x.ai", keyHint: /^xai-/ },
	custom: { name: "Other service", url: "", model: "", key: true },
	local: { name: "On this device", url: "", model: "", key: false },
	network: { name: "On your network", url: "", model: "", key: false },
};

/** The services with a key, for the setup list. */
export const SERVICES: AiProvider[] = ["openrouter", "anthropic", "openai", "gemini", "groq", "mistral", "deepseek", "xai", "custom"];

/** AI's check of one answer. */
export interface AiCheck {
	grade: 1 | 2 | 3 | 4;
	right: string[];
	missed: string[];
	/** Exact parts of the answer that are wrong. Not in checks kept before 0.13.5. */
	wrong?: string[];
	/** Exact parts of the answer that are partly right or unclear. */
	unclear?: string[];
}

export interface PluginData {
	settings: Settings;
	/** Scheduling state per topic: a note path, or "obsi:<word>" for an Obsi app item. */
	cards: Record<string, CardState>;
	/** Kept AI checks, so the same answer is never asked twice. */
	memo: Record<string, AiCheck>;
	/** The version last run, for What's new. */
	seenVersion: string;
	/** The welcome was shown. */
	welcomed: boolean;
	/** What the topics file had at the last write, so a topic keeps its change time. */
	topicSync: OwnState;
	/** What this device last wrote to cards-<device>.json: the cards from card notes, for the apps. */
	cardSync: OwnState;
	/** Word details from the dictionary, by word in lower case. */
	dict: Record<string, WordInfo>;
	/** The days you checked something, like "2026-12-07", for the streak. */
	days: string[];
	/** Cards and words you said you know, by id, with when. They no longer come up. */
	known: Record<string, number>;
	/** Check my words results, by paragraph (checkKey), with when: they show again when you go back to it. */
	checked: Record<string, { at: number; checks: WordCheck[]; topic?: { id: string; ai: AiCheck | null } }>;
	/** When it last said the saved checks take much room. */
	checkedWarned: number;
	/** When you last graded each topic here, on this computer. A Fuzzy in an app after that puts it first. */
	wroteAt: Record<string, number>;
	/** Word notes this plugin wrote: path to a hash of what it wrote. A note that differs was changed by you, and is never written again. */
	wordNotes: Record<string, string>;
	/** The film at the top of the list now. */
	film: FilmNow | null;
	/** When you wrote about each film, and which ones you passed on. */
	films: FilmLog;
}

/** Fills in anything missing from saved data, so an older data.json still loads. */
export function mergeData(raw: unknown): PluginData {
	const d = (raw && typeof raw === "object" ? raw : {}) as Partial<PluginData>;
	const s = (d.settings ?? {}) as Partial<Settings>;
	const old = s as { saveTo?: string };
	const ai = { ...DEFAULT_SETTINGS.ai, ...sameTypes(DEFAULT_SETTINGS.ai, s.ai) };
	if (!(ai.provider in PROVIDERS)) ai.provider = "openrouter";
	if (ai.checkScope !== "paragraph") ai.checkScope = "section";
	const deep = { ...DEFAULT_SETTINGS.deep, ...sameTypes(DEFAULT_SETTINGS.deep, s.deep) };
	if (!(deep.provider in PROVIDERS)) deep.provider = "deepseek";
	if (!["auto", "none", "low", "high", "max"].includes(deep.think)) deep.think = "auto";
	return {
		settings: {
			...DEFAULT_SETTINGS,
			...sameTypes(DEFAULT_SETTINGS, withoutOld(s)),
			// 0.1 had only the guided way. A new install, and every old one, starts simple.
			style: s.style === "guided" ? "guided" : "simple",
			show: s.show === "due" || s.show === "all" ? s.show : "few",
			textSize: s.textSize === "small" || s.textSize === "large" ? s.textSize : "medium",
			noteName: s.noteName === "full" || s.noteName === "none" ? s.noteName : "short",
			// 0.2: one tag, "tag". Now a list.
			tags: cleanTags(Array.isArray(s.tags) ? s.tags : [(s as { tag?: unknown }).tag ?? "write"]),
			obsiSync: s.obsiSync === "read" || s.obsiSync === "off" ? s.obsiSync : "both",
			folders: Array.isArray(s.folders) ? s.folders.filter((f): f is string => typeof f === "string" && !!f.trim()) : [],
			addRecent: cleanRecent(s.addRecent),
			kinds: { ...DEFAULT_SETTINGS.kinds, ...Object.fromEntries(Object.entries(obj(s.kinds)).filter((e): e is [string, boolean] => typeof e[1] === "boolean")) },
			// 0.1: "saveTo" was where answers were saved. Now you write in the note itself.
			writeIn: s.writeIn ?? (old.saveTo === "topic" ? "topic" : "open"),
			// 0.4: two toggles for the Obsi kinds. Now one toggle a kind.
			shows: showsFrom(s),
			listSort: s.listSort === "name" || s.listSort === "kind" || s.listSort === "answered" ? s.listSort : "due",
			listKind: typeof s.listKind === "string" ? s.listKind : "",
			listTag: typeof s.listTag === "string" ? s.listTag : "",
			listDesc: s.listDesc === true,
			hideDone: s.hideDone === true,
			dueOnly: s.dueOnly === true,
			afterGrade: s.afterGrade === "next" || s.afterGrade === "open" || s.afterGrade === "close" ? s.afterGrade : "auto",
			listFollow: s.listFollow !== false,
			doneLast: s.doneLast !== false,
			listTop: s.listTop === "section" ? "section" : "next",
			ai,
			deep,
			wordFolder: typeof s.wordFolder === "string" && s.wordFolder.trim() ? s.wordFolder.trim().replace(/^\/+|\/+$/g, "") : "Words",
		},
		cards: Object.fromEntries(Object.entries(obj(d.cards)).filter(([, c]) => c && typeof c === "object").map(([id, c]) => [id, upgradeCard(id, c)])),
		memo: obj(d.memo) as PluginData["memo"],
		seenVersion: typeof d.seenVersion === "string" ? d.seenVersion : "",
		welcomed: d.welcomed === true,
		topicSync: { known: obj(d.topicSync?.known) as PluginData["topicSync"]["known"], gone: obj(d.topicSync?.gone) as PluginData["topicSync"]["gone"] },
		cardSync: { known: obj(d.cardSync?.known) as PluginData["cardSync"]["known"], gone: obj(d.cardSync?.gone) as PluginData["cardSync"]["gone"] },
		dict: d.dict && typeof d.dict === "object" ? d.dict : {},
		days: Array.isArray(d.days) ? d.days.filter((x): x is string => typeof x === "string") : [],
		known: d.known && typeof d.known === "object" ? d.known : {},
		checked: d.checked && typeof d.checked === "object" ? d.checked : {},
		checkedWarned: typeof d.checkedWarned === "number" ? d.checkedWarned : 0,
		wroteAt: d.wroteAt && typeof d.wroteAt === "object" ? d.wroteAt : {},
		wordNotes: d.wordNotes && typeof d.wordNotes === "object" ? d.wordNotes : {},
		film: d.film && typeof d.film === "object" && typeof d.film.id === "string" && typeof d.film.path === "string" && typeof d.film.ask === "string" ? d.film : null,
		films: obj(d.films) as FilmLog,
	};
}

/** A plain object, or an empty one for anything else (null, a list, a string). */
function obj(v: unknown): Record<string, unknown> {
	return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/**
 * Only the saved values that have the same type as their default: a hand edit or a sync conflict that
 * left null or a number where text goes falls back to the default, instead of breaking the plugin.
 */
function sameTypes<T extends object>(defaults: T, saved: unknown): Partial<T> {
	const out: Record<string, unknown> = {};
	const d = defaults as Record<string, unknown>;
	for (const [k, v] of Object.entries(obj(saved))) {
		const want = d[k];
		if (!(k in d)) out[k] = v;
		else if (Array.isArray(want) ? Array.isArray(v) : want !== null && typeof want === "object" ? v !== null && typeof v === "object" && !Array.isArray(v) : typeof v === typeof want) out[k] = v;
	}
	return out as Partial<T>;
}

/** Settings from older versions that are gone now. */
function withoutOld(s: Partial<Settings>): Partial<Settings> {
	const out = { ...s } as Record<string, unknown>;
	for (const k of ["retention", "maxDays", "obsiWords", "obsiCards", "tag", "saveTo"]) delete out[k];
	return out;
}

function showsFrom(s: Partial<Settings>): Record<ShowKind, boolean> {
	const old = s as { obsiWords?: boolean; obsiCards?: boolean };
	const out = { ...DEFAULT_SETTINGS.shows };
	if (old.obsiWords === false) out.word = false;
	if (old.obsiCards === false) out.card = out.quote = false;
	for (const k of SHOW_KINDS) if (typeof s.shows?.[k] === "boolean") out[k] = s.shows[k];
	return out;
}

/** Tags with no "#", no spaces, no doubles, in lower case. At least "write". */
export function cleanTags(list: unknown[]): string[] {
	const out = list.map((t) => (typeof t === "string" ? t.trim().replace(/^#+/, "").toLowerCase() : "")).filter((t) => t && !/\s/.test(t));
	const unique = [...new Set(out)];
	return unique.length ? unique : ["write"];
}
