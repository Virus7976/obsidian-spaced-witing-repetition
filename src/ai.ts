// Optional AI check. Off until set up. It sends a short piece of the note and your answer,
// asks for a short answer, and keeps it, so the same answer is never asked twice.
import { requestUrl, type App } from "obsidian";
import { addressProblem } from "./safety";
import { PROVIDERS, type AiCheck, type AiSettings, type PluginData } from "./settings";
import { cut, forAi, hashId } from "./text";
import { usesWord } from "./words";
import type { AiExplain, DictEntry } from "./explainWord";
import { parseWordNote, WORD_NOTE_SYSTEM, type WordNote } from "./wordNotes";

/** On, a model, a safe address, and a key when the service needs one. */
function ready(s: { on: boolean; provider: keyof typeof PROVIDERS; baseUrl: string; model: string }, key: string): boolean {
	if (!s.on || !s.baseUrl.trim() || !s.model.trim()) return false;
	if (PROVIDERS[s.provider]?.key !== false && !key) return false;
	return addressProblem(s.baseUrl, key !== "") === null;
}

/** How much of the note and the answer AI sees, in letters. About 4 letters a token. */
const NOTE_MAX = 2400;
const ANSWER_MAX = 1400;
const MAX_TOKENS = 360;
const MAX_MEMO = 300;
/** How much a model may think. Auto: as the model does by itself. */
export type Think = "auto" | "none" | "low" | "high" | "max";
/** Extra room for the thinking, on top of the answer. */
const THINK_ROOM: Record<Think, number> = { none: 0, low: 2048, auto: 8192, high: 8192, max: 24576 };
/** Anthropic: the thinking budget, a little under the room. */
const THINK_BUDGET: Record<Think, number> = { none: 0, low: 1536, auto: 4096, high: 7168, max: 22528 };

/** What one call needs: where it goes and which model. */
export type AiTarget = Pick<AiSettings, "provider" | "app" | "baseUrl" | "model">;

const SYSTEM =
	"You check a learner's short written answer against their own note on the topic. " +
	"Judge understanding, not wording or style. The note may hold more than the question asks: only judge what the question needs. " +
	"Grade: 1 = wrong or mostly missing, 2 = partly right with real gaps, 3 = right, small gaps, 4 = clear and complete. " +
	"right: up to 3 things the answer got right. missed: up to 3 things wrong or missing that matter, most important first. " +
	"Each item under 15 words, plain English. Use the note's facts first. You may also use what you know: always catch a wrong fact, and name a missing point the note lacks only when the question clearly needs it. " +
	"Never count as missed what the question itself already says. " +
	"wrong: up to 3 parts of the answer that are wrong. unclear: up to 3 parts of the answer that are only partly right or unclear. " +
	"For wrong and unclear, copy the answer's own words exactly, 2 to 12 words each, no changes. Leave them empty when there are none. " +
	'Answer with JSON only: {"grade": n, "right": ["..."], "missed": ["..."], "wrong": ["..."], "unclear": ["..."]}';

export class Ai {
	/** Set when the last call failed, for the view and Settings to explain. */
	lastError = "";
	private busy = new Map<string, Promise<AiCheck | null>>();

	constructor(
		private app: App,
		private data: () => PluginData,
		private save: () => void,
	) {}

	private get s() {
		return this.data().settings.ai;
	}

	/** The key for the service. Never kept in data.json. */
	key(): string {
		if (!PROVIDERS[this.s.provider]?.key) return "";
		return this.savedKey();
	}

	savedKey(name = this.s.keyName): string {
		try {
			return this.app.secretStorage.getSecret(name) ?? "";
		} catch {
			return "";
		}
	}

	/** Ready to use: turned on, a safe address, a model, and a key when it needs one. */
	usable(): boolean {
		return ready(this.s, this.key());
	}

	private get d() {
		return this.data().settings.deep;
	}

	/** The heavy AI is set up and ready. */
	deepUsable(): boolean {
		return ready(this.d, PROVIDERS[this.d.provider]?.key ? this.savedKey(this.d.keyName) : "");
	}

	/** Which AI does heavy jobs: the heavy one when ready, else the main one. Null: none. */
	heavy(): { t: AiTarget; key: string } | null {
		if (this.deepUsable()) return { t: this.d, key: PROVIDERS[this.d.provider]?.key ? this.savedKey(this.d.keyName) : "" };
		return this.usable() ? { t: this.s, key: this.key() } : null;
	}

	/** A full reference for a word, from the heavy AI. Null when it did not answer. */
	async wordNote(word: string, meaning: string, dict: DictEntry | null, think: Think): Promise<{ note: WordNote; model: string } | null> {
		const h = this.heavy();
		if (!h || !word.trim()) return null;
		let n = 0;
		const senses = dict ? dict.senses.flatMap((s) => s.defs.map((d) => `${++n}. ${s.pos}: ${cut(d.def, 200)}`)) : [];
		const user =
			`Word: ${cut(word.trim(), 80)}${meaning ? `\nMeaning they are learning: ${cut(meaning, 300)}` : ""}` +
			(senses.length ? `\nDictionary meanings (Wiktionary):\n${senses.join("\n")}` : "\nThe dictionary does not have this word: every meaning is from what you know (from 0).") +
			(dict?.origin ? `\nDictionary origin: ${cut(dict.origin, 400)}` : "");
		const text = await this.call(h.t, h.key, WORD_NOTE_SYSTEM, user, 1800, think).catch(() => "");
		const note = parseWordNote(text);
		if (!note && text) this.lastError = "AI's answer could not be read.";
		return note ? { note, model: h.t.model } : null;
	}

	/** A check kept from before, or null. Costs nothing. */
	kept(prompt: string, note: string, answer: string): AiCheck | null {
		return this.data().memo[memoKey(prompt, note, answer)] ?? null;
	}

	/** AI's grade, what was right and what was missed. Null when AI did not answer (see lastError). */
	async checkAnswer(prompt: string, note: string, answer: string): Promise<AiCheck | null> {
		const key = memoKey(prompt, note, answer);
		const memo = this.data().memo;
		if (memo[key]) return memo[key];
		if (!this.usable()) return null;
		const running = this.busy.get(key);
		if (running) return running;
		const job = (async () => {
			const user = `Question: ${prompt}\n\nNote:\n${forAi(note, NOTE_MAX)}\n\nAnswer:\n${cut(answer.trim(), ANSWER_MAX)}`;
			const text = await this.call(this.s, this.key(), SYSTEM, user, MAX_TOKENS);
			const out = parseCheck(text, answer);
			if (!out) {
				if (text) this.lastError = "AI's answer could not be read. Try again, or pick another model.";
				return null;
			}
			memo[key] = out;
			const keys = Object.keys(memo);
			if (keys.length > MAX_MEMO) for (const k of keys.slice(0, keys.length - MAX_MEMO)) delete memo[k];
			this.save();
			return out;
		})().finally(() => this.busy.delete(key));
		this.busy.set(key, job);
		return job;
	}

	/** Emoji that fit a topic name, best first, at most 12. Empty when AI is not set up or did not answer. */
	async emojis(name: string): Promise<string[]> {
		if (!this.usable() || !name.trim()) return [];
		const system = "You pick emoji for a study topic. Answer with only 12 emoji that fit the topic, best first, separated by spaces. Pick emoji that show the thing itself, not feelings. No words.";
		const text = await this.call(this.s, this.key(), system, `Topic: ${cut(name.trim(), 120)}`, 120).catch(() => "");
		return splitEmojis(text);
	}

	/** A deeper note on a word: its feel, how it is used, its roots, and if it fits the sentence it is in. */
	async explainWord(word: string, meaning: string, sentence: string): Promise<AiExplain | null> {
		if (!this.usable() || !word.trim()) return null;
		const system =
			"You explain an English word to a learner who already knows its basic meaning. Plain English, short. " +
			"nuance: the feel of the word, its tone, and how it differs from close words (1-2 sentences). " +
			"use: what it usually goes with: the words and grammar around it, like a preposition (1-2 sentences, with a short example). " +
			"roots: where the word comes from, and how that helps to remember it (1 sentence). " +
			"here: if a sentence is given, does the word fit it, and if not, a better way to say it (1-2 sentences); else empty. " +
			'Answer with JSON only: {"nuance": "...", "use": "...", "roots": "...", "here": "..."}';
		const user = `Word: ${cut(word.trim(), 80)}${meaning ? `\nMeaning they learn: ${cut(meaning, 200)}` : ""}${sentence ? `\nSentence: ${cut(sentence.trim(), 500)}` : ""}`;
		const text = await this.call(this.s, this.key(), system, user, 500).catch(() => "");
		const m = /\{[\s\S]*\}/.exec(text);
		if (!m) return null;
		try {
			const j = JSON.parse(m[0]) as Record<string, unknown>;
			const s = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 500) : "");
			const out = { nuance: s(j.nuance), use: s(j.use), roots: s(j.roots), here: s(j.here) };
			return out.nuance || out.use || out.roots ? out : null;
		} catch {
			return null;
		}
	}

	/** Check my words: for each word, if the paragraph uses it right, and a right sentence. Null when AI did not answer. */
	async checkWords(paragraph: string, words: WordAsk[]): Promise<WordCheck[] | null> {
		if (!this.usable()) return null;
		// Many words in one call: the answer gets long and can be cut off, and then none of it can be read.
		// So at most WORDS_PER_CALL a call, all at the same time.
		if (words.length > WORDS_PER_CALL) {
			const parts: WordAsk[][] = [];
			for (let i = 0; i < words.length; i += WORDS_PER_CALL) parts.push(words.slice(i, i + WORDS_PER_CALL));
			const got = await Promise.all(parts.map((p) => this.checkWords(paragraph, p)));
			const all = got.flatMap((g) => g ?? []);
			return all.length ? all : null;
		}
		// Where each word is: AI can miss a word that is there, or a form of it. Every real meaning from the
		// dictionary too, so a use in another real meaning ("a cardinal sin") is not marked down.
		const list = words
			.map((w) => `- ${w.word}${w.found ? ` (written as "${w.found}"${w.where ? `, in: "${cut(w.where, 200)}"` : ""})` : ""}${w.meaning ? ": " + cut(w.meaning, 160) : ""}${w.senses?.length ? `\n  Dictionary meanings: ${w.senses.map((d) => cut(d, 90)).join(" | ")}` : ""}`)
			.join("\n");
		const user = `Words:\n${list}\n\nParagraph:\n${cut(paragraph.trim(), ANSWER_MAX * 2)}`;
		// Judging a word in a sentence is worth a moment of thinking.
		const text = await this.call(this.s, this.key(), WORDS_SYSTEM, user, 200 + 320 * words.length, "low");
		const out = parseWordChecks(
			text,
			words.map((w) => w.word),
			words.map((w) => w.found ?? ""),
			paragraph,
		);
		if (!out && text) this.lastError = "AI's answer could not be read. Try again, or pick another model.";
		return out;
	}

	/** Tries a setup before it is saved. Returns null when it answers, else the reason in plain words. */
	async check(cfg: AiTarget, key: string): Promise<string | null> {
		const answer = await this.call(cfg, key, "Answer with the single word: ready", "Are you there?", 8);
		return answer ? null : this.lastError || "No answer came back.";
	}

	private headers(s: AiTarget, key: string): Record<string, string> {
		const h: Record<string, string> = { "Content-Type": "application/json" };
		if (PROVIDERS[s.provider]?.style === "anthropic") {
			if (key) h["x-api-key"] = key;
			h["anthropic-version"] = "2023-06-01";
		} else if (key) h.Authorization = `Bearer ${key}`;
		if (s.provider === "openrouter") {
			h["HTTP-Referer"] = "https://github.com/Virus7976/obsidian-spaced-witing-repetition";
			h["X-Title"] = "Spaced Writing";
		}
		return h;
	}

	/**
	 * On OpenRouter many models think first by default (Claude Haiku 5.5 does), and the thinking can use up
	 * every token, so no answer comes back. This job is small: ask with no thinking. A model that must think
	 * (Gemini 3.8 Flash) says no to that, or answers empty: then ask once more with a little thinking and more room.
	 */
	private async call(s: AiTarget, key: string, system: string, user: string, maxTokens: number, think: Think | false = false): Promise<string> {
		if (think && think !== "none" && (s.provider === "openrouter" || s.provider === "deepseek" || PROVIDERS[s.provider]?.style === "anthropic")) {
			// Think first: fewer wrong calls. A model that cannot think answers the usual way.
			const answer = await this.callOnce(s, key, system, user, maxTokens + THINK_ROOM[think], think);
			if (answer || this.lastError === "The key was not accepted.") return answer;
			if (s.provider !== "openrouter") return this.callOnce(s, key, system, user, maxTokens, "");
		}
		if (s.provider !== "openrouter") return this.callOnce(s, key, system, user, maxTokens, "");
		const answer = await this.callOnce(s, key, system, user, maxTokens, "none");
		if (answer || this.lastError === "The key was not accepted.") return answer;
		return this.callOnce(s, key, system, user, maxTokens + 2048, "low");
	}

	private async callOnce(s: AiTarget, key: string, system: string, user: string, maxTokens: number, effort: "" | Think): Promise<string> {
		const thinks = effort !== "" && effort !== "none";
		this.lastError = "";
		// Checked at each call: a key never goes to an address that could be read on the way.
		const problem = addressProblem(s.baseUrl, key !== "");
		if (problem) {
			this.lastError = problem;
			return "";
		}
		const anthropic = PROVIDERS[s.provider]?.style === "anthropic";
		const base = s.baseUrl.replace(/\/+$/, "");
		const own = s.provider === "local" || s.provider === "network";
		// A service that never answers must not leave "Checking…" up for ever. A model that thinks, or runs on
		// a slow computer, gets more time.
		const limit = (thinks ? 7 : 3) * 60_000;
		let timer = 0;
		const late = new Promise<"late">((ok) => (timer = window.setTimeout(() => ok("late"), limit)));
		try {
			const req = requestUrl({
				url: base + (anthropic ? "/messages" : "/chat/completions"),
				method: "POST",
				headers: this.headers(s, key),
				body: JSON.stringify(
					anthropic
						? thinks
							? { model: s.model, max_tokens: maxTokens, thinking: { type: "enabled", budget_tokens: THINK_BUDGET[effort] }, system, messages: [{ role: "user", content: user }] }
							: { model: s.model, max_tokens: maxTokens, temperature: 0.2, system, messages: [{ role: "user", content: user }] }
						: {
								model: s.model,
								temperature: 0.2,
								max_tokens: maxTokens,
								// Thinking models in Ollama would spend every token thinking. This job is small.
								...(own ? { reasoning_effort: "none" } : {}),
								// DeepSeek thinks first unless told not to: none for quick jobs. Auto: as it does by itself.
								...(s.provider === "deepseek" && effort !== "auto" ? { reasoning_effort: thinks ? effort : "none" } : {}),
								// OpenRouter: how much to think (auto: as the model does), and keep the thinking out of the answer.
								...(s.provider === "openrouter" && effort ? { reasoning: { ...(effort === "auto" ? {} : { effort: effort === "max" ? "high" : effort }), exclude: true } } : {}),
								messages: [
									{ role: "system", content: system },
									{ role: "user", content: user },
								],
							},
				),
				throw: false,
			});
			// A late answer that fails later must not show as an error.
			req.catch(() => undefined);
			const res = await Promise.race([req, late]);
			if (res === "late") {
				this.lastError = `AI did not answer in ${limit / 60_000} minutes. Try again, or pick a faster model.`;
				return "";
			}
			let json: unknown = null;
			try {
				json = res.json as unknown;
			} catch {
				json = null;
			}
			if (res.status === 401 || res.status === 403) {
				this.lastError = own ? `${s.app || "The model app"} asked for a key.` : "The key was not accepted.";
				return "";
			}
			if (res.status >= 400) {
				const msg = (json as { error?: { message?: string } | string } | null)?.error;
				const text = typeof msg === "string" ? msg : msg?.message;
				this.lastError = `The service said ${res.status}${text ? ": " + text.slice(0, 160) : ""}`;
				return "";
			}
			const text = anthropic
				? ((json as { content?: { type?: string; text?: string }[] } | null)?.content ?? [])
						.filter((c) => c.type === "text")
						.map((c) => c.text ?? "")
						.join("")
				: ((json as { choices?: { message?: { content?: string } }[] } | null)?.choices?.[0]?.message?.content ?? "");
			const answer = text.replace(/<think>[\s\S]*?(<\/think>|$)/gi, "").trim();
			this.lastError = answer ? "" : "This model gave no answer. A small model that does not think first works best.";
			return answer;
		} catch (e) {
			this.lastError = own
				? `${s.app || "The model app"} is not running${s.provider === "network" ? " on that computer, or it does not let other computers in" : ""}.`
				: e instanceof Error
					? e.message
					: "Could not reach the service";
			return "";
		} finally {
			window.clearTimeout(timer);
		}
	}

	/** The models a service offers, small and fast first. Null with lastError set when the list could not be read. */
	async listModels(s: AiTarget, key: string): Promise<ServiceModel[] | null> {
		const problem = addressProblem(s.baseUrl, key !== "");
		if (problem) {
			this.lastError = problem;
			return null;
		}
		try {
			const req = requestUrl({ url: s.baseUrl.replace(/\/+$/, "") + "/models", method: "GET", headers: this.headers(s, key), throw: false });
			req.catch(() => undefined);
			const res = await Promise.race([req, new Promise<null>((ok) => window.setTimeout(() => ok(null), 20_000))]);
			if (!res) {
				this.lastError = "The service did not answer in 20 seconds.";
				return null;
			}
			if (res.status === 401 || res.status === 403) {
				this.lastError = "The key was not accepted.";
				return null;
			}
			if (res.status >= 400) {
				this.lastError = `The service said ${res.status}`;
				return null;
			}
			const raw = (res.json as { data?: unknown[]; models?: unknown[] } | null) ?? {};
			return rankModels((raw.data ?? raw.models ?? []) as RawModel[]);
		} catch (e) {
			this.lastError = e instanceof Error ? e.message : "Could not reach the service";
			return null;
		}
	}
}

function memoKey(prompt: string, note: string, answer: string): string {
	// "v3": answers checked with older rules are checked again.
	return hashId("v3\u0000" + prompt + "\u0000" + forAi(note, NOTE_MAX) + "\u0000" + answer.trim());
}

/** Same text with case and spaces ignored, to find AI's quotes in the answer. */
const loose = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Reads AI's JSON. Null when it is not there or not right. With [answer], quotes that are not really in the answer are dropped. */
export function parseCheck(text: string, answer?: string): AiCheck | null {
	const m = /\{[\s\S]*\}/.exec(text);
	if (!m) return null;
	let j: unknown;
	try {
		j = JSON.parse(m[0]);
	} catch {
		return null;
	}
	const o = j as { grade?: unknown; right?: unknown; missed?: unknown; wrong?: unknown; unclear?: unknown };
	const g = typeof o.grade === "number" ? o.grade : parseInt(String(o.grade), 10);
	if (!(g >= 1 && g <= 4)) return null;
	const list = (v: unknown) =>
		Array.isArray(v)
			? v
					.filter((x): x is string => typeof x === "string" && x.trim() !== "")
					.map((x) => x.trim().slice(0, 200))
					.slice(0, 3)
			: [];
	const whole = answer === undefined ? null : loose(answer);
	const quotes = (v: unknown) => list(v).filter((q) => q.length >= 3 && (whole === null || whole.includes(loose(q))));
	return { grade: Math.round(g) as AiCheck["grade"], right: list(o.right), missed: list(o.missed), wrong: quotes(o.wrong), unclear: quotes(o.unclear) };
}

/** AI's answer for one word in Check my words. */
export interface WordCheck {
	word: string;
	/** As you wrote it. Empty when it is not in the paragraph. */
	found: string;
	right: boolean;
	/** Close but not quite: the meaning fits, the way it is used does not. Never true with right. */
	almost: boolean;
	/** The right spelling, when you spelled it wrong. */
	spelling: string;
	why: string;
	/** Your own sentence, fixed. Only when almost or wrong. */
	fix: string;
	/** A word that fits what you meant, when this one does not. */
	instead: string;
	/** A sentence that uses it the right way. */
	example: string;
}

/** At most two sentences, never cut in a word: a long answer is hard to read in the side bar. */
export function shortWhy(text: string, max = 220, n = 2): string {
	const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text];
	let out = sentences.slice(0, n).join("").trim() || text;
	if (out.length > max) out = out.slice(0, max).replace(/\s+\S*$/, "") + "…";
	return out;
}

/** AI's answer for Check my words, made safe. Null when it cannot be read. */
export function parseWordChecks(text: string, asked: string[], written: string[] = [], paragraph = ""): WordCheck[] | null {
	const list = wordItems(text);
	if (!list) return null;
	const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
	const out: WordCheck[] = [];
	for (const x of list) {
		const word = str(x?.word, 80);
		const mine = asked.find((a) => a.toLowerCase() === word.toLowerCase());
		if (!mine || out.some((o) => o.word === mine)) continue;
		// "Not used", for a word that is in the paragraph: AI missed it. No result is better than a wrong one.
		if (!str(x.found, 80) && written[asked.indexOf(mine)]) continue;
		const spelling = str(x.spelling, 80);
		// An example that does not use the word teaches nothing: drop it.
		const example = str(x.example, 300);
		const result = str(x.result, 10).toLowerCase();
		const found = str(x.found, 80);
		// Only a real spelling of this word: not "right", not another word.
		const spelt = spelling.toLowerCase() === found.toLowerCase() || !usesWord(spelling, mine) ? "" : spelling;
		let right = result ? result === "right" : x.right === true || x.right === "true";
		// Right: a short why. Almost or wrong: room to teach what was off.
		let why = result === "right" ? shortWhy(str(x.why, 600), 300) : shortWhy(str(x.why, 800), 480, 4);
		// The fix is their own sentence with only the spelling changed: the use was right.
		// An apostrophe is spelling too: "the courtesan's would leave" for "the courtesans would leave".
		const bare = (w: string) => w.toLowerCase().replace(/['’]/g, "");
		if (!right && spelt && (bare(found) === bare(spelt) || onlySpelling(paragraph, found, spelt, str(x.fix, 400)))) {
			right = true;
			why = `You used it right. Only the spelling was off: ${spelt}.`;
		}
		// "A sense that is not the one you are learning", and no mistake named: another real meaning, used
		// right. That is right (a cardinal sin, for cardinal saved as a number).
		const fullWhy = str(x.why, 600);
		const otherSense = /\b(another|different|other|second) (real |common |valid )?(meaning|sense)\b|\bnot the (one|sense|meaning) you are learning\b|\bsense that is not the one\b/i.test(fullWhy);
		const namesMistake = /\b(wrong|incorrect|misused|doesn'?t fit|does not fit|do not fit|don'?t fit|should be|should use|instead of|not used|awkward|odd|a stretch|unclear|grammar|preposition|no sense|make sense|makes sense|nonsense|must be|needs to be|read literally|literally)\b/i.test(fullWhy);
		// A why that turns ("fits X, but ..."): it names a problem, even in words the list above does not have.
		const turns = /\b(but|however|though|although|yet|not|never|cannot|can't|isn't|wasn't|doesn't|don't)\b/i.test(fullWhy);
		if (!right && result !== "wrong" && otherSense && !namesMistake) {
			right = true;
		}
		// "Almost", but the why only says the meaning fits and names no mistake: it is right.
		if (!right && result === "almost" && !namesMistake && !turns && /\b(fits|is right|is correct|works|used (it )?(well|right|correctly))\b/i.test(fullWhy)) {
			right = true;
			if (spelt) why = `You used it right. Only the spelling was off: ${spelt}.`;
		}
		// "Right, though the sentence is awkward": the why names a problem, so it is not right.
		const flagged = right && /\b(awkward|odd|clumsy|unnatural|strange|a stretch|not quite|doesn'?t quite|does not quite|unclear)\b/i.test(why);
		if (flagged) right = false;
		const almost = flagged || (!right && result === "almost");
		out.push({
			word: mine,
			found,
			right,
			almost,
			spelling: spelt,
			why,
			// A fix without the word teaches nothing about it: the instead word says that part.
			fix: right || !usesWord(str(x.fix, 400), mine) ? "" : str(x.fix, 400),
			instead: right ? "" : str(x.instead, 40),
			example: usesWord(example, mine) ? example : "",
		});
	}
	return out.length ? out : null;
}

/**
 * The items of {"words": [...]}. When the answer was cut off, the items that are whole are still kept:
 * one cut-off word must not lose the others.
 */
export function wordItems(text: string): Record<string, unknown>[] | null {
	const m = /\{[\s\S]*\}/.exec(text);
	if (m) {
		try {
			const list = (JSON.parse(m[0]) as { words?: unknown }).words;
			if (Array.isArray(list)) return list as Record<string, unknown>[];
		} catch {
			// Cut off or broken: read the whole items one by one, below.
		}
	}
	const at = text.search(/"words"\s*:\s*\[/);
	if (at < 0) return null;
	const out: Record<string, unknown>[] = [];
	let depth = 0;
	let start = -1;
	let inStr = false;
	for (let i = text.indexOf("[", at) + 1; i < text.length; i++) {
		const c = text[i];
		if (inStr) {
			if (c === "\\") i++;
			else if (c === '"') inStr = false;
			continue;
		}
		if (c === '"') inStr = true;
		else if (c === "{") {
			if (depth++ === 0) start = i;
		} else if (c === "}" && depth > 0 && --depth === 0) {
			try {
				out.push(JSON.parse(text.slice(start, i + 1)) as Record<string, unknown>);
			} catch {
				// Skip a broken item.
			}
		} else if (c === "]" && depth === 0) break;
	}
	return out.length ? out : null;
}

/** True when `fix` is a sentence of `paragraph` with only `found` spelled as `spelling`. */
export function onlySpelling(paragraph: string, found: string, spelling: string, fix: string): boolean {
	const flat = (t: string) =>
		t
			.toLowerCase()
			.replace(/[^\p{L}\p{N}]+/gu, " ")
			.trim();
	const f = flat(fix);
	if (!paragraph || !found || f.split(" ").length < 3) return false;
	const esc = found.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const fixed = paragraph.replace(new RegExp(esc, "gi"), spelling);
	const want = f.split(" ");
	// Each sentence: the same words, give or take one or two small ones ("so", "and", "the").
	return fixed.split(/[.!?\n]+/).some((sentence) => {
		const have = flat(sentence).split(" ").filter(Boolean);
		if (!have.includes(spelling.toLowerCase())) return false;
		const extra = smallDiff(have, want);
		return extra !== null && extra.length <= 2 && extra.every((w) => SMALL_WORDS.has(w));
	});
}

const SMALL_WORDS = new Set("so and but then the a an to that which just".split(" "));

/** The words added or taken away between a and b, when the rest is the same in order. Null when more differs. */
function smallDiff(a: string[], b: string[]): string[] | null {
	// Longest common run in order (both are one sentence: short).
	const n = a.length;
	const m = b.length;
	const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
	const out: string[] = [];
	let i = 0;
	let j = 0;
	while (i < n || j < m) {
		if (i < n && j < m && a[i] === b[j]) {
			i++;
			j++;
		} else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) out.push(b[j++]);
		else out.push(a[i++]);
		if (out.length > 4) return null;
	}
	return out;
}

/** A word to check: its meaning, and where it is in the paragraph. */
type WordAsk = { word: string; meaning: string; found?: string; where?: string; senses?: string[] };

/** Words in one AI call. */
const WORDS_PER_CALL = 5;

const WORDS_SYSTEM =
	"You check how a learner used their vocabulary words in a paragraph they wrote. Talk to the learner as you. For each listed word, find where they used it. " +
	"It may be misspelled or in another form (plural, past tense, -ly, or another part of speech: educable for educably). Ignore other mistakes in the paragraph. " +
	"The meaning after each word is the one they are learning, but a word can have more than one meaning. " +
	"Dictionary meanings lists the real meanings of the word, and may give use: and mistake: lines from their word note. Follow them: a mistake: line says the fix to give. A use that fits any of them, with the right grammar, is right: never almost or wrong only because it is not the meaning they are learning. " +
	"When they used another real meaning of the word the right way, the result is right: say in why that it is another meaning, and give the one they are learning. " +
	"Check facts before you call a use wrong. " +
	"A figure of speech (a metaphor: the atrium of your mind) is right when it keeps the real meaning of the word; it is almost or wrong only when that meaning does not fit. Never mark a use down only for being figurative. " +
	"Judge the whole phrase the word sits in, not the word alone. Read their sentence with the meaning put in place of the word (criticize them with raiment = criticize them with clothing). " +
	"If that says something they surely did not mean, the word plays the wrong part in the sentence (the wrong preposition, the wrong thing doing or getting the action): that is almost, or wrong when the meaning is lost. " +
	"For example: criticize them with raiment is almost: raiment is clothing, so you criticize people for their raiment, not with it. " +
	"Never call a use right but awkward or odd: awkward is almost, and why names what is off. " +
	"Judge the form they wrote, in their sentence. Another form of the word that fits the sentence is right: never ask for the listed form when the sentence needs the form they used. " +
	"found: the word as they wrote it, or empty when it is not used. A word with (written as ...) is in the paragraph in that form: judge that use, never call it missing. " +
	'result: "right" when the meaning and the grammar both fit. "almost" when the meaning is close but the use is off: wrong grammar for this word ' +
	"(an object after a verb that takes none, the wrong preposition), or a shade of meaning that is a little off. " +
	'"wrong" when the meaning does not fit. A spelling mistake alone does not change the result. ' +
	"spelling: the right spelling when they misspelled it, else empty. A wrong or missing apostrophe (courtesan's for courtesans) is spelling, not grammar: it does not change the result. " +
	"why, for right: two short sentences, under 40 words, plain English. First what the word means. Then why it fits their sentence: quote the words around it and say what the word does there (in he sat pedantically, it says how he sat). Never only define the word. " +
	"why, for almost or wrong: teach them, in 3 or 4 short sentences, under 70 words, plain English. First, what their sentence says now when read with the real meaning. " +
	"Then the exact mistake and why it is one. Then what the word really means and how people use it. " +
	"For example: She alleviated him says she made him less bad. Alleviate takes a problem as its object, not a person: you alleviate pain, worry or a shortage. " +
	"Say what their own sentence says, read word for word, never what an example says. Keep its sense: a sentence that says someone would not do a thing stays that way. " +
	"Never only say that the meaning fits: if it fits, the result is right. " +
	"fix: for almost or wrong, their own sentence fixed so it uses the word (in any form) the right way. Rebuild their sentence around the word: change the words around it as much as needed so the word is used the most common way people use it (not a rare pattern) and the sentence sounds natural. Keep what they meant: never turn it around. Only the sentence with the word, not the paragraph. It MUST contain the word. When the word cannot be used right there, fix is empty: give instead. " +
	"instead: for almost or wrong, one word that fits what they meant, if there is one; else empty. " +
	"example: one short new sentence that MUST contain the word itself, used right in meaning and grammar. Never repeat their mistake. " +
	"Before you answer, read your fix and example again: each must be correct, natural English. If a fix would be worse than what they wrote, they were right. " +
	"Then read your why: if it names no mistake (it says the use fits, or is fine), the result is right, never almost. " +
	"Another form used right (emaciated for emaciation: he looks emaciated) is right, not almost. " +
	'Answer with JSON only: {"words":[{"word":"...","found":"...","result":"right","spelling":"","why":"...","fix":"","instead":"","example":"..."}]}';

export interface ServiceModel {
	id: string;
	/** Price or a short note, for the picker. */
	hint: string;
}

interface RawModel {
	id?: string;
	name?: string;
	pricing?: { prompt?: string; completion?: string };
	architecture?: { output_modalities?: string[] };
}

const THINKS = /(^|[/-])(o\d|r1|qwq)\b|think|reason/i;
const NOT_TEXT = /embed|whisper|tts|dall-e|image|audio|realtime|moderation|transcribe|search|vision-preview|guard|rerank|veo|imagen|aqa/i;
const SMALL = /mini|nano|lite|flash|haiku|small|8b|instant|tiny|3b|1b|ministral|chat$/i;

/** Text models only, the small fast ones first, models that think first last. */
export function rankModels(list: RawModel[]): ServiceModel[] {
	const out: (ServiceModel & { score: number; price: number })[] = [];
	const seen = new Set<string>();
	for (const m of list) {
		const id = (m.id ?? m.name ?? "").replace(/^models\//, "");
		if (!id || seen.has(id) || NOT_TEXT.test(id)) continue;
		if (m.architecture?.output_modalities && !m.architecture.output_modalities.includes("text")) continue;
		seen.add(id);
		const thinks = THINKS.test(id);
		const inP = parseFloat(m.pricing?.prompt ?? "");
		const outP = parseFloat(m.pricing?.completion ?? "");
		const price = isFinite(inP) && isFinite(outP) ? inP + outP : NaN;
		const cost = isFinite(price) ? (price === 0 ? "free" : `$${(inP * 1e6).toFixed(2)} / $${(outP * 1e6).toFixed(2)} per 1M tokens`) : "";
		const hint = thinks ? (cost ? cost + " · thinks first, uses more" : "thinks first, uses more") : cost;
		out.push({ id, hint, score: (thinks ? 100 : 0) + (SMALL.test(id) ? 0 : 10), price: isFinite(price) && price > 0 ? price : 1 });
	}
	return out.sort((a, b) => a.score - b.score || a.price - b.price || a.id.localeCompare(b.id)).map(({ id, hint }) => ({ id, hint }));
}

/** The emoji in an AI answer, each once, at most 12. Words and marks between them are left out. */
export function splitEmojis(text: string): string[] {
	// One emoji: a picture, with its variation mark, skin tone, and the parts joined to it (👩‍🔬).
	const one = /\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*)*/gu;
	const out: string[] = [];
	for (const m of (text || "").matchAll(one)) {
		const segment = m[0];
		if (out.includes(segment)) continue;
		out.push(segment);
		if (out.length >= 12) break;
	}
	return out;
}
