// Write about a film: one film you watched, with one question, at the top of the list. The films are the
// notes the Reel plugin keeps (type: film or tv, status: watched). Only their properties are read.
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
	tmdb?: number;
	poster?: string;
}

/** The film at the top of the list now. */
export interface FilmNow {
	id: string;
	path: string;
	title: string;
	ask: string;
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

/** Reads a Reel note's properties. Null when it is not a film or series you watched to the end. */
export function readFilm(fm: Record<string, unknown> | null | undefined, path: string): Film | null {
	if (!fm || (fm.type !== "film" && fm.type !== "tv")) return null;
	if (fm.status !== "watched" && fm.status !== "completed") return null;
	const title = typeof fm.title === "string" || typeof fm.title === "number" ? String(fm.title).trim() : "";
	if (!title) return null;
	const tmdb = Number(fm.tmdb_id) || undefined;
	const rating = Number(fm.rating);
	return {
		id: tmdb ? `${fm.type}:${tmdb}` : path,
		path,
		title,
		year: Number(fm.year) || undefined,
		rating: rating > 0 && rating <= 5 ? rating : undefined,
		lead: leadName(Array.isArray(fm.characters) ? fm.characters[0] : undefined),
		tmdb,
		poster: typeof fm.poster === "string" && fm.poster && !/^https?:/.test(fm.poster) ? fm.poster : undefined,
	};
}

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

/** The questions for one film. With quotes you saved, one of them is a quote. No quote is ever made up. */
export function filmAsks(f: Film, quotes: string[], rand: () => number = Math.random): string[] {
	const t = f.title;
	const asks = [
		`Which scene in ${t} do you remember best? Why that one?`,
		`What is ${t} really about, under the story?`,
		`Tell the story of ${t} in three sentences.`,
		`What does ${t} make you see in your own life?`,
	];
	if (f.lead) {
		asks.push(`What does ${f.lead} want in ${t}, and what does it cost?`);
		asks.push(`Would you make the same choices as ${f.lead} in ${t}?`);
	}
	if (f.rating !== undefined) {
		const stars = `${f.rating} ${f.rating === 1 ? "star" : "stars"}`;
		asks.push(f.rating >= 3.5 ? `You gave ${t} ${stars}. What earned them?` : `You gave ${t} ${stars}. What would make it better?`);
	}
	if (quotes.length) asks.push(`“${quotes[Math.floor(rand() * quotes.length)]}” When do you hear this in ${t}, and why does it matter?`);
	return asks;
}

/** One question. A quote you saved comes up half the time. */
export function pickAsk(f: Film, quotes: string[], not = "", rand: () => number = Math.random): string {
	const all = filmAsks(f, quotes, rand);
	const quote = quotes.length ? all[all.length - 1] : "";
	if (quote && quote !== not && rand() < 0.5) return quote;
	const list = all.filter((a) => a !== not);
	return list[Math.floor(rand() * list.length)] ?? all[0];
}

/**
 * The next film: one you never wrote about, else the one you wrote about the longest ago. A film you
 * passed on waits two weeks. `not` is the one up now.
 */
export function pickFilm(films: Film[], log: FilmLog, not = "", now = Date.now(), rand: () => number = Math.random): Film | null {
	const others = films.filter((f) => f.id !== not);
	const pool = others.length ? others : films;
	const open = pool.filter((f) => now - (log[f.id]?.passed ?? 0) > PASS_DAYS * DAY);
	const from = open.length ? open : pool;
	const fresh = from.filter((f) => !log[f.id]?.wrote);
	if (fresh.length) return fresh[Math.floor(rand() * fresh.length)] ?? null;
	return [...from].sort((a, b) => (log[a.id]?.wrote ?? 0) - (log[b.id]?.wrote ?? 0))[0] ?? null;
}
