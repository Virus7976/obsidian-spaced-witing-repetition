// The scheduler: FSRS (Free Spaced Repetition Scheduler), version 5, with its default weights.
// No Obsidian parts, so it can be tested on its own.

/** 1 = Again (forgot), 2 = Hard, 3 = Good, 4 = Easy. */
export type Grade = 1 | 2 | 3 | 4;

export interface CardState {
	/** Days until recall falls to 90%. 0 for a topic never written about. */
	stability: number;
	/** 1 (easy) to 10 (hard). */
	difficulty: number;
	/** When it is due, in ms. */
	due: number;
	/** When it was last written about, in ms. 0 when never. */
	last: number;
	reps: number;
	lapses: number;
	/** The last prompt kinds used, newest first, so the next prompt is different. */
	recent: string[];
}

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;
export const DAY = 24 * 60 * 60 * 1000;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function newCard(now: number): CardState {
	return { stability: 0, difficulty: 0, due: now, last: 0, reps: 0, lapses: 0, recent: [] };
}

/** The chance to recall after t days with stability s. */
export function retrievability(t: number, s: number): number {
	return Math.pow(1 + (FACTOR * t) / s, DECAY);
}

/** Days until recall falls to the wanted level. */
export function intervalDays(s: number, retention: number, maxDays: number): number {
	const days = (s / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
	return clamp(Math.round(days), 1, maxDays);
}

function initDifficulty(g: Grade): number {
	return W[4] - Math.exp(W[5] * (g - 1)) + 1;
}

function nextDifficulty(d: number, g: Grade): number {
	const delta = -W[6] * (g - 3);
	const d1 = d + (delta * (10 - d)) / 9;
	return clamp(W[7] * initDifficulty(4) + (1 - W[7]) * d1, 1, 10);
}

function recallStability(d: number, s: number, r: number, g: Grade): number {
	const hard = g === 2 ? W[15] : 1;
	const easy = g === 4 ? W[16] : 1;
	return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
}

function forgetStability(d: number, s: number, r: number): number {
	const f = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
	return Math.min(f, s);
}

/** The card after a grade. It never changes the card it is given. */
export function review(card: CardState, g: Grade, now: number, retention: number, maxDays: number): CardState {
	let stability: number;
	let difficulty: number;
	if (card.reps === 0 || card.stability <= 0) {
		stability = W[g - 1];
		difficulty = clamp(initDifficulty(g), 1, 10);
	} else {
		const days = Math.max(0, (now - card.last) / DAY);
		difficulty = nextDifficulty(card.difficulty, g);
		if (days < 1) {
			// The same day: a small step only.
			stability = card.stability * Math.exp(W[17] * (g - 3 + W[18]));
		} else {
			const r = retrievability(days, card.stability);
			stability = g === 1 ? forgetStability(card.difficulty, card.stability, r) : recallStability(card.difficulty, card.stability, r, g);
		}
	}
	stability = Math.max(0.1, stability);
	const days = intervalDays(stability, retention, maxDays);
	return {
		...card,
		stability,
		difficulty,
		due: now + days * DAY,
		last: now,
		reps: card.reps + 1,
		lapses: card.lapses + (g === 1 && card.reps > 0 ? 1 : 0),
	};
}

/** The days each grade would give, for the grade buttons. */
export function preview(card: CardState, now: number, retention: number, maxDays: number): Record<Grade, number> {
	const out = {} as Record<Grade, number>;
	for (const g of [1, 2, 3, 4] as Grade[]) out[g] = Math.round((review(card, g, now, retention, maxDays).due - now) / DAY);
	return out;
}

/** "1 day", "3 weeks", "2 months". */
export function daysLabel(days: number): string {
	if (days < 14) return days === 1 ? "1 day" : `${days} days`;
	if (days < 60) return `${Math.round(days / 7)} weeks`;
	if (days < 365) return `${Math.round(days / 30)} months`;
	const y = Math.round((days / 365) * 10) / 10;
	return y === 1 ? "1 year" : `${y} years`;
}

/** "1d", "3w", "2mo": short, for a button. */
export function shortDays(days: number): string {
	if (days < 14) return `${days}d`;
	if (days < 60) return `${Math.round(days / 7)}w`;
	if (days < 365) return `${Math.round(days / 30)}mo`;
	return `${Math.round((days / 365) * 10) / 10}y`;
}

export interface QueueItem {
	path: string;
	card: CardState | undefined;
}

/**
 * The topics for one session: due ones first (most overdue first), then new ones, up to n.
 * New topics come in a stable random order from the seed, so the same day gives the same picks.
 */
export function pickSession(items: QueueItem[], now: number, n: number, seed: number): QueueItem[] {
	const due = items.filter((i) => i.card && i.card.reps > 0 && i.card.due <= now).sort((a, b) => a.card!.due - b.card!.due);
	const fresh = items.filter((i) => !i.card || i.card.reps === 0);
	const shuffled = shuffle(fresh, seed);
	return [...due, ...shuffled].slice(0, Math.max(0, n));
}

/**
 * Every item in one list: due ones first (most overdue first), then new ones (in a seeded order), then,
 * when `later` is true, the ones not due yet (soonest first).
 */
export function orderAll(items: QueueItem[], now: number, seed: number, later: boolean): QueueItem[] {
	const due = items.filter((i) => i.card && i.card.reps > 0 && i.card.due <= now).sort((a, b) => a.card!.due - b.card!.due);
	const fresh = shuffle(
		items.filter((i) => !i.card || i.card.reps === 0),
		seed,
	);
	const rest = later ? items.filter((i) => i.card && i.card.reps > 0 && i.card.due > now).sort((a, b) => a.card!.due - b.card!.due) : [];
	return [...due, ...fresh, ...rest];
}

/** How many topics are due now, and how many are new. */
export function counts(items: QueueItem[], now: number): { due: number; fresh: number } {
	let due = 0;
	let fresh = 0;
	for (const i of items) {
		if (!i.card || i.card.reps === 0) fresh++;
		else if (i.card.due <= now) due++;
	}
	return { due, fresh };
}

/** The next due time among topics already written about, or 0. */
export function nextDue(items: QueueItem[]): number {
	let next = 0;
	for (const i of items) if (i.card && i.card.reps > 0 && (!next || i.card.due < next)) next = i.card.due;
	return next;
}

/** A seeded shuffle (mulberry32), so a test can know the order. */
export function shuffle<T>(list: T[], seed: number): T[] {
	const out = list.slice();
	let a = seed >>> 0;
	const rand = () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}
