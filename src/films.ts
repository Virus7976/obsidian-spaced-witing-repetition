// Write about a film: one film you watched, with one question, at the top of the list. The films are the
// notes the Reel plugin keeps (type: film or tv, status: watched), and the ObsiTube app's film notes. They are only read, never changed.
// No Obsidian parts, so it can be tested on its own.

/** A film or series you watched. */
export interface Film {
	/** "film:329865", or the note's path when it has no TMDB number. */
	id: string;
	path: string;
	title: string;
	year?: number;
	/** Your stars, 0.5 to 5. */
	rating?: number;
	/** The first name in the cast list, when it is a real name. */
	lead?: string;
	/** The second one. */
	second?: string;
	/** Every character, to know who speaks in a line you wrote down. */
	characters?: string[];
	director?: string;
	genres?: string[];
	/** The day you last watched it: "2026-12-19". */
	seen?: string;
	/** How many times you watched it. */
	times?: number;
	/** Reel does not have it as watched yet. Only when you pick a film yourself. */
	unmarked?: boolean;
	tmdb?: number;
	poster?: string;
}

/** The film at the top of the list now. */
export interface FilmNow {
	id: string;
	path: string;
	title: string;
	ask: string;
	/** The words the question is about: a line from the film, or one of your own. It shows above the question. */
	quote?: string;
	/** Who says it, or when you wrote it. */
	from?: string;
	/** The questions this film had already, so each one is new. */
	asked?: string[];
	/** You picked it yourself: it stays until you write about it. */
	chosen?: boolean;
	/** When it was picked. */
	at: number;
	/** The note its heading was put in. */
	note?: string;
}

/** For each film: when you last wrote about it, and when you last asked for another one. */
export type FilmLog = Record<string, { wrote?: number; passed?: number }>;

const DAY = 24 * 60 * 60 * 1000;
/** A film you passed on does not come back for this long, while there are others. */
const PASS_DAYS = 14;
/** A film you watched this many days ago or less comes first: it is still fresh. */
const FRESH_DAYS = 7;

/**
 * Reads the properties of a Reel note, or of an ObsiTube film note with a day you watched it. Null when it is not a film or series you watched to the end. any: also
 * one that is not marked as watched, for when you pick a film yourself.
 */
export function readFilm(fm: Record<string, unknown> | null | undefined, path: string, any = false): Film | null {
	if (!fm) return null;
	const tube = fm.type === "obsitube-movie";
	if (!tube && fm.type !== "film" && fm.type !== "tv") return null;
	const watched = tube ? typeof fm.watched === "string" && !!fm.watched : fm.status === "watched" || fm.status === "completed";
	if (!watched && !any) return null;
	const title = typeof fm.title === "string" || typeof fm.title === "number" ? String(fm.title).trim() : "";
	if (!title) return null;
	const tmdb = Number(fm.tmdb_id) || undefined;
	const rating = Number(fm.rating);
	const characters = strings(fm.characters);
	const day = tube ? fm.watched : fm.last_watched_date;
	const lead = leadName(characters[0]);
	const second = leadName(characters[1]);
	return {
		id: tmdb ? `${fm.type === "tv" ? "tv" : "film"}:${tmdb}` : path,
		path,
		title,
		year: Number(fm.year) || undefined,
		rating: rating > 0 && rating <= 5 ? rating : undefined,
		lead,
		second: lead && second && second !== lead ? second : undefined,
		characters,
		director: strings(fm.director).map(linkText)[0] || undefined,
		genres: strings(fm.genres).map(linkText),
		seen: /^\d{4}-\d{2}-\d{2}/.exec(typeof day === "string" ? day : "")?.[0],
		times: Number(fm.watch_count) || undefined,
		unmarked: watched ? undefined : true,
		tmdb,
		poster: typeof fm.poster === "string" && fm.poster && !/^https?:/.test(fm.poster) ? fm.poster : undefined,
	};
}

/** Each film once: Reel's note when there is one, since it knows more, else the one ObsiTube wrote. */
export function oneEach(films: { film: Film; tube: boolean }[]): Film[] {
	const out = new Map<string, Film>();
	for (const { film } of [...films].sort((a, b) => Number(a.tube) - Number(b.tube))) if (!out.has(film.id)) out.set(film.id, film);
	return [...out.values()];
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string" && !!x.trim());

/** "[[Movies/People/David Fincher|David Fincher]]" is "David Fincher". */
const linkText = (s: string): string => s.replace(/^\[\[(?:[^\]|]*\|)?([^\]]*)\]\]$/, "$1").replace(/^.*\//, "").trim();

/** "Colt Seavers", from "Colt Seavers (voice)" or "Bruce Wayne / Batman". Not "Self" or "8-Year-Old Hannah". */
function leadName(raw: unknown): string | undefined {
	if (typeof raw !== "string") return undefined;
	const name = raw.replace(/\(.*?\)/g, "").split("/")[0].trim();
	return /^\p{Lu}[^\d]*$/u.test(name) && name.length <= 40 && !/^(self|himself|herself|themselves|narrator|various|additional)\b/i.test(name) ? name : undefined;
}

/** The lines you highlighted in an ObsiTube film note. AI's notes in callouts are not quotes. */
export function filmQuotes(markdown: string): string[] {
	const out: string[] = [];
	const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
	for (const block of body.split(/\r?\n(?![ \t]*>)/)) {
		const lines = block
			.split(/\r?\n/)
			.filter((l) => /^\s*>/.test(l))
			.map((l) => l.replace(/^\s*>\s?/, "").trim());
		if (!/^(==|🟡|🟢|🔴|🔵|🟣|🟠)/u.test(lines[0] ?? "")) continue;
		const text = lines
			.filter((l) => !/^\[[\d:]+\]\(/.test(l) && !/^[—-]\s*[\d:]+$/.test(l))
			.join(" ")
			.replace(/==/g, "")
			.replace(/^\s*[🟡🟢🔴🔵🟣🟠]\s*/u, "")
			// Subtitles split a sentence as "Dave... ...this": one mark is enough.
			.replace(/\.{3}\s*\.{3}/g, "… ")
			.replace(/\s+/g, " ")
			.trim();
		// A long one would push the list off the side bar.
		if (text.length >= 8 && text.length <= 140) out.push(text);
	}
	return out;
}

/** A line to ask about. from: who says it, or when you wrote it. */
export interface Line {
	text: string;
	from?: string;
}

/**
 * What you wrote in Reel's note of the film: your reviews and notes. Lines of dialogue you wrote down
 * ("Nash: Infinite.", or words in quote marks) are quotes. The rest is what you thought.
 */
export function filmNoteLines(markdown: string, characters: string[] = []): { quotes: Line[]; own: Line[] } {
	const quotes: Line[] = [];
	const own: Line[] = [];
	const names = new Set(characters.flatMap((c) => c.toLowerCase().match(/[\p{L}'’-]{3,}/gu) ?? []));
	const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
	let day: string | null = null;
	/** A question someone asks: it waits for its answer, so the two are one quote. */
	let question: { text: string } | null = null;
	for (const raw of body.split(/\r?\n/)) {
		const line = raw.trim();
		const before = question;
		question = null;
		const head = /^#{1,6}\s+(.*)$/.exec(line);
		if (head) {
			// "## 5 Sep 2026 · ★★★★" is a review of that day. "## Notes" and ObsiTube's "## Review" are yours too. Any other part is not read.
			day = /^\d{1,2} \p{L}+ \d{4}/u.exec(head[1])?.[0] ?? (/^(notes|review)$/i.test(head[1].trim()) ? "" : null);
			continue;
		}
		if (day === null || !line || /^(>|\^|!\[|\||```|<|[-*+] |\d+\. )/.test(line) || /\[\[|\]\(|https?:/.test(line)) continue;
		const said = /^([\p{L}][\p{L} .'’-]{1,30}):\s+(.+)$/u.exec(line);
		if (said && said[1].toLowerCase().split(/\s+/).some((w) => names.has(w))) {
			const who = said[1].trim();
			const text = bare(said[2]);
			const both = before ? `${before.text} ${who}: ${text}` : "";
			if (text.endsWith("?")) question = { text: `${who}: ${text}` };
			else if (both && fits(both, 20)) quotes.push({ text: both });
			// "But it is not proven yet." says nothing without the line before it.
			else if (fits(text, 20) && !/^(but|and|so|or|because|you haven.t)\b/i.test(text)) quotes.push({ text, from: who });
			continue;
		}
		const marked = [...line.matchAll(/["“]([^"“”]+)["”]/g)].map((m) => bare(m[1])).filter((t) => fits(t, 20));
		if (marked.length) quotes.push(...marked.map((text) => ({ text })));
		else {
			const text = start(line);
			if (text.length >= 25) own.push({ text, from: day || undefined });
		}
	}
	return { quotes, own };
}

const bare = (s: string): string => s.replace(/^["“]|["”]$/g, "").replace(/[*_=]{2,}/g, "").trim();
const fits = (s: string, min: number): boolean => s.length >= min && s.length <= 140;

/** The first sentences that fit in the side bar. One sentence that is too long is cut at a word. */
function start(line: string): string {
	const text = line.replace(/[*_=]{2,}/g, "").replace(/\s+/g, " ").trim();
	if (text.length <= 140) return text;
	const cut = text.slice(0, 140);
	const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
	return end >= 25 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "") + "…";
}

/** A question, and the words it is about when it has some. */
export interface Ask {
	ask: string;
	quote?: string;
	from?: string;
}

const byGenre = new Map<string, (t: string) => string>(Object.entries({
	Comedy: (t: string) => `What made you laugh in ${t}? Why is it funny?`,
	Horror: (t: string) => `What is the real fear in ${t}, under the scares?`,
	Romance: (t: string) => `What does ${t} say about love? Do you agree?`,
	War: (t: string) => `What does ${t} say about war that a history book does not?`,
	History: (t: string) => `What did ${t} teach you about its time?`,
	"Science Fiction": (t: string) => `What does ${t} say about our own time?`,
	Mystery: (t: string) => `When did you guess the answer in ${t}? What gave it away?`,
	Thriller: (t: string) => `Which moment in ${t} was the most tense? How did it do that?`,
	Crime: (t: string) => `Who is guilty in ${t}, and of what?`,
	Drama: (t: string) => `What is the hardest choice in ${t}? What would you do?`,
	Fantasy: (t: string) => `What in the world of ${t} do you wish was real? Why?`,
	Action: (t: string) => `What is the fight in ${t} really about?`,
	Documentary: (t: string) => `What did ${t} change in how you think?`,
}));

/** The questions about the film itself, from what Reel knows about it. */
export function filmAsks(f: Film): Ask[] {
	const t = f.title;
	const asks = [
		`Which scene in ${t} do you remember best? Why that one?`,
		`Which line from ${t} stayed with you? What does it mean to you?`,
		`What is ${t} really about, under the story?`,
		`Tell the story of ${t} in three sentences.`,
		`What does ${t} make you see in your own life?`,
		`What does the end of ${t} say to you?`,
		`Who should watch ${t}? Say why.`,
	];
	if (f.lead) {
		asks.push(`What does ${f.lead} want in ${t}, and what does it cost?`);
		asks.push(`Would you make the same choices as ${f.lead} in ${t}?`);
		if (f.second) asks.push(`How do ${f.lead} and ${f.second} change each other in ${t}?`);
	}
	if (f.director) asks.push(`${f.director} made ${t}. What did you notice in how it is made?`);
	for (const g of f.genres ?? []) {
		const ask = byGenre.get(g);
		if (ask) asks.push(ask(t));
	}
	if ((f.times ?? 0) > 1) asks.push(`You watched ${t} ${f.times} times. What did you see only later?`);
	if (f.rating !== undefined) {
		const stars = `${f.rating} ${f.rating === 1 ? "star" : "stars"}`;
		asks.push(f.rating >= 3.5 ? `You gave ${t} ${stars}. What earned them?` : `You gave ${t} ${stars}. What would make it better?`);
	}
	return asks.map((ask) => ({ ask }));
}

/** The questions about one line from the film. */
export function quoteAsks(line: Line): Ask[] {
	return [
		"What does this quote mean to you?",
		"Where is this true in your own life?",
		"Do you agree with this? Say why.",
		"Say this in your own words.",
		"When do you hear this in the story, and why does it matter?",
	].map((ask) => ({ ask, quote: line.text, from: line.from }));
}

/** The questions about something you wrote about the film before. */
export function ownAsks(line: Line): Ask[] {
	return ["You wrote this. Do you still think so?", "You wrote this. Which scene made you think it?", "You wrote this. Say more."].map((ask) => ({ ask, quote: line.text, from: line.from }));
}

/** One question, as text to compare. */
export const askKey = (a: Ask): string => (a.quote ? `${a.quote}|${a.ask}` : a.ask);

/**
 * One question. With quotes, one comes up half the time, and first of all what it means to you. With your
 * own old words, those come up now and then. `asked`: the ones this film had, which wait until all are done.
 * No quote is ever made up.
 */
export function pickAsk(f: Film, lines: { quotes: Line[]; own: Line[] }, asked: string[] = [], rand: () => number = Math.random): Ask {
	const one = <T>(list: T[]): T => list[Math.floor(rand() * list.length)];
	const open = (list: Ask[]) => list.filter((a) => !asked.includes(askKey(a)));
	const quotes = open(lines.quotes.flatMap(quoteAsks));
	const own = open(lines.own.flatMap(ownAsks));
	const film = open(filmAsks(f));
	if (quotes.length && (rand() < 0.5 || !(own.length || film.length))) {
		const mean = quotes.filter((a) => a.ask.startsWith("What does this quote mean"));
		return one(mean.length && rand() < 0.5 ? mean : quotes);
	}
	if (own.length && (rand() < 0.25 || !film.length)) return one(own);
	if (film.length) return one(film);
	// Every one was asked: start again, but not with the one that is up.
	const all = [...lines.quotes.flatMap(quoteAsks), ...lines.own.flatMap(ownAsks), ...filmAsks(f)];
	return one(all.filter((a) => askKey(a) !== asked[asked.length - 1]));
}

/** The quote as it goes into your note, under the film's heading. */
export function quoteBlock(a: { quote?: string; from?: string }): string {
	if (!a.quote) return "";
	return `> “${a.quote.replace(/[“”]/g, '"')}”${a.from ? ` (${a.from})` : ""}\n`;
}

/**
 * The next film: one you never wrote about, and first of all one you watched this week. Else the one you
 * wrote about the longest ago. A film you passed on waits two weeks. `not` is the one up now.
 */
export function pickFilm(films: Film[], log: FilmLog, not = "", now = Date.now(), rand: () => number = Math.random): Film | null {
	const others = films.filter((f) => f.id !== not);
	const pool = others.length ? others : films;
	const open = pool.filter((f) => now - (log[f.id]?.passed ?? 0) > PASS_DAYS * DAY);
	const from = open.length ? open : pool;
	const fresh = from.filter((f) => !log[f.id]?.wrote);
	const week = fresh.filter((f) => f.seen && now - Date.parse(f.seen) < FRESH_DAYS * DAY);
	if (week.length) return [...week].sort((a, b) => (b.seen ?? "").localeCompare(a.seen ?? ""))[0];
	if (fresh.length) return fresh[Math.floor(rand() * fresh.length)] ?? null;
	return [...from].sort((a, b) => (log[a.id]?.wrote ?? 0) - (log[b.id]?.wrote ?? 0))[0] ?? null;
}

/** The films to pick from: the ones you watched last first, then the other watched ones, then the rest by name. */
export function filmOrder(films: Film[]): Film[] {
	return [...films].sort((a, b) => Number(!!a.unmarked) - Number(!!b.unmarked) || (b.seen ?? "").localeCompare(a.seen ?? "") || a.title.localeCompare(b.title));
}
