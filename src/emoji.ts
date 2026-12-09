// Emoji for a note: the `emoji` property, shown in the list in place of the note's initials.
// The full list (about 1,900 emoji, each with tags) comes from Emojibase on jsDelivr, once, and is kept
// in the plugin's folder. Without the network a short built-in list is used.
import { requestUrl } from "obsidian";

export interface Emoji {
	/** The emoji itself. */
	e: string;
	/** Its name, like "anatomical heart". */
	label: string;
	/** Words that go with it, like heart, organ, pulse. */
	tags: string[];
}

export const EMOJI_URL = "https://cdn.jsdelivr.net/npm/emojibase-data@16/en/compact.json";

/** A small list for school topics, used when the full list cannot be had. */
export const BUILT_IN: Emoji[] = (
	[
		["🫀", "anatomical heart", "heart organ blood pulse circulatory cardiology cardiovascular cardiac coronary ventricle ventricular valves circulation"],
		["🫁", "lungs", "lungs lung breath breathing respiratory pulmonary organ"],
		["🧠", "brain", "brain mind nerve neuron psychology think"],
		["🦴", "bone", "bone skeleton skeletal"],
		["🩸", "drop of blood", "blood cell circulatory circulation bloodstream arteries vein capillaries plasma"],
		["🧬", "dna", "dna gene genetics evolution life biology"],
		["🦠", "microbe", "microbe bacteria virus cell germ biology"],
		["🔬", "microscope", "microscope science cell lab biology"],
		["🧪", "test tube", "chemistry test lab experiment science"],
		["⚗️", "alembic", "chemistry distill reaction"],
		["⚛️", "atom symbol", "atom physics nuclear particle"],
		["🧲", "magnet", "magnet magnetism physics force"],
		["⚡", "high voltage", "electricity energy power physics"],
		["🌍", "globe", "earth world geography planet"],
		["🗺️", "world map", "map geography country"],
		["🌋", "volcano", "volcano geology earth"],
		["🌱", "seedling", "plant growth biology photosynthesis"],
		["🌳", "deciduous tree", "tree plant forest ecology"],
		["🐾", "paw prints", "animal zoology"],
		["🪐", "ringed planet", "planet space astronomy solar"],
		["🔭", "telescope", "space astronomy star"],
		["🧮", "abacus", "math count number arithmetic"],
		["📐", "triangular ruler", "geometry math angle triangle"],
		["➗", "divide", "math division algebra"],
		["📈", "chart increasing", "graph data statistics economics function"],
		["💰", "money bag", "money economics finance"],
		["🏛️", "classical building", "history ancient rome greece government"],
		["⚔️", "crossed swords", "war battle history conflict"],
		["👑", "crown", "king queen monarchy history"],
		["📜", "scroll", "history document law"],
		["⚖️", "balance scale", "law justice government"],
		["🗳️", "ballot box", "vote election government politics"],
		["📖", "open book", "book reading english literature story"],
		["✍️", "writing hand", "writing essay english"],
		["🗣️", "speaking head", "language speech speak"],
		["🎭", "performing arts", "drama theatre play"],
		["🎨", "artist palette", "art paint drawing"],
		["🎵", "musical note", "music song"],
		["💻", "laptop", "computer code programming"],
		["⚙️", "gear", "engineering machine mechanics"],
		["🍎", "red apple", "food nutrition health"],
		["🧘", "person in lotus position", "health mind wellbeing"],
	] as [string, string, string][]
).map(([e, label, tags]) => ({ e, label, tags: tags.split(" ") }));

/** The full list, with the school words of the built-in list added to the same emoji: 🫀 gets "circulatory". */
export function withSchoolTags(list: Emoji[]): Emoji[] {
	const bare = (e: string) => e.replace(/️/g, "");
	const extra = new Map(BUILT_IN.map((b) => [bare(b.e), b.tags]));
	return list.map((x) => {
		const more = extra.get(bare(x.e));
		return more ? { ...x, tags: [...new Set([...x.tags, ...more])] } : x;
	});
}

/** The Emojibase list as kept: only real emoji with tags, no skin tones, flags of letters or parts. */
export function parseEmojibase(text: string): Emoji[] {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return [];
	}
	if (!Array.isArray(raw)) return [];
	const out: Emoji[] = [];
	for (const x of raw as { unicode?: unknown; label?: unknown; tags?: unknown; group?: unknown }[]) {
		if (typeof x?.unicode !== "string" || typeof x.label !== "string") continue;
		// Parts, letters, and the man and woman copies of the same emoji ("man vampire"): more kinds to pick from.
		if (x.group === 2 || /^regional indicator/.test(x.label) || /^(man|woman|men|women) /.test(x.label)) continue;
		const tags = Array.isArray(x.tags) ? x.tags.filter((t): t is string => typeof t === "string") : [];
		out.push({ e: x.unicode, label: x.label, tags });
	}
	return withSchoolTags(out);
}

const STOP = new Set(["the", "a", "an", "of", "and", "or", "in", "on", "to", "for", "my", "notes", "note", "part", "parts", "v1", "v2", "system", "open", "closed", "flow", "type", "types", "attack", "failure", "disease", "form", "forms", "way"]);

/** The words of a name, plain and lower case: "The Circulatory System" → circulatory, system. */
export function nameWords(name: string): string[] {
	return name
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter((w) => w.length > 1 && !STOP.has(w));
}

/** Plural and simple forms of a word, so "cells" finds "cell" and "chemistry" finds "chemical" less well. */
function forms(w: string): string[] {
	const out = [w];
	if (w.endsWith("ies")) out.push(w.slice(0, -3) + "y");
	else if (w.endsWith("es")) out.push(w.slice(0, -2));
	if (w.endsWith("s") && !w.endsWith("ss")) out.push(w.slice(0, -1));
	return out;
}

/**
 * The emoji that best fit a name, best first. A word of the name counts more than a related word (from
 * a word list online), and a tag or a whole word of the label counts more than part of a word.
 */
export function suggestEmojis(name: string, related: string[], list: Emoji[], max = 24): Emoji[] {
	const words = nameWords(name).flatMap(forms);
	const near = related
		.map((w) => w.toLowerCase().trim())
		.filter((w) => w && !words.includes(w))
		.flatMap(forms);
	const score = new Map<Emoji, number>();
	for (const e of list) {
		const label = e.label.toLowerCase().split(/\s+/);
		let own = 0;
		let others = 0;
		for (const w of words) {
			if (label.includes(w)) own += 6;
			else if (e.tags.includes(w)) own += 4.5;
			// Part of a long word: "photosynthesis" and "photosynthetic".
			else if (w.length >= 6 && e.tags.some((t) => t.length >= 6 && (t.startsWith(w) || w.startsWith(t)))) own += 1.5;
		}
		// A related word alone is often a word with two meanings ("bar" for laws): it needs two matches.
		for (const w of near) {
			if (label.includes(w)) others += 2;
			else if (e.tags.includes(w)) others += 1.5;
		}
		if (own > 0 || others >= 3) score.set(e, own + others);
	}
	return [...score.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, max)
		.map(([e]) => e);
}

/** The words of Datamuse's answer, each word once: "blood flow" gives blood and flow. */
export function datamuseWords(json: unknown): string[] {
	if (!Array.isArray(json)) return [];
	const out: string[] = [];
	for (const x of json as { word?: unknown }[]) {
		if (typeof x?.word !== "string") continue;
		for (const w of nameWords(x.word)) if (!out.includes(w)) out.push(w);
	}
	return out;
}

/**
 * Words that mean about the same as the name, and words that often go with each of its words, from
 * Datamuse: for "Circulatory System", blood, cardiovascular, arteries, ventricle. Empty without the network.
 */
export async function relatedWords(name: string): Promise<string[]> {
	const words = nameWords(name);
	if (!words.length) return [];
	const ask = async (q: string): Promise<string[]> => {
		try {
			const r = await Promise.race([requestUrl({ url: `https://api.datamuse.com/words?${q}&max=12`, throw: false }), new Promise<null>((ok) => window.setTimeout(() => ok(null), 4000))]);
			return r && r.status === 200 ? datamuseWords(r.json) : [];
		} catch {
			return [];
		}
	};
	const lists = await Promise.all([ask("ml=" + encodeURIComponent(words.join(" "))), ...words.slice(0, 3).map((w) => ask("rel_trg=" + encodeURIComponent(w)))]);
	return [...new Set(lists.flat())];
}
