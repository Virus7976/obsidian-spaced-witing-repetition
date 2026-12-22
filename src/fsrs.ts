// The scheduler: the same FSRS-6 and answer rules as the Obsi apps (obsi-core data/ReviewCards.kt),
// so a card gets the same next date here and on the phone. Cards have the apps' ReviewCard shape, so
// they go into the shared sync files as they are. No Obsidian parts, so it can be tested on its own.

/** 1 = Again (wrong), 2 = Hard, 3 = Good (right), 4 = Easy. Spaced Writing uses 1 and 3. */
export type Grade = 1 | 2 | 3 | 4;

/** A card, in the apps' ReviewCard shape. `recent` is this plugin's own and is never shared. */
export interface CardState {
	id: string;
	/** When it is due, in ms. */
	due: number;
	/** How many times it went to review (was kept). */
	step: number;
	dropped: boolean;
	/** FSRS memory: about how many days until recall falls to 90%. 0: not set yet. */
	stability: number;
	/** FSRS: 1 (easy) to 10 (hard). */
	difficulty: number;
	/** When it was last answered, in ms. 0: never. */
	lastAt: number;
	/** 0 new, 1 learning, 2 review, 3 learning again after a lapse. */
	state: number;
	/** Which learning step: 0 is 1 minute, 1 is 10 minutes. */
	learnStep: number;
	lapses: number;
	/** When it was first studied. 0: never. */
	firstAt: number;
	buriedUntil: number;
	chosen: boolean;
	/** Only here: the last prompt kinds used, newest first, so the next prompt is different. */
	recent?: string[];
}

export const NEW = 0;
export const LEARNING = 1;
export const REVIEW = 2;
export const RELEARNING = 3;

const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DECAY = -W[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
export const RETENTION = 0.9;
export const MAX_DAYS = 36500;
const S_MIN = 0.001;
export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;
const LEARN_STEPS = [MINUTE, 10 * MINUTE];
const RELEARN = 10 * MINUTE;
/** A card with no FSRS memory yet, from before FSRS: its stability from how many times it was kept. */
const OLD_STABILITY = [1, 3, 7, 16, 35, 90, 180];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** A new card. */
export function newCard(id: string, now: number): CardState {
	return { id, due: now, step: 0, dropped: false, stability: 0, difficulty: 0, lastAt: 0, state: NEW, learnStep: 0, lapses: 0, firstAt: 0, buriedUntil: 0, chosen: true, recent: [] };
}

/** The card's kind: a card from before states that was ever kept counts as a review card. */
export function kindOf(c: CardState): number {
	return c.state === NEW && c.step > 0 ? REVIEW : c.state;
}

/** The last answer was a miss (Wrong, or Missed in an app): it is learned again, from its first step. */
export function isMissed(c: CardState | undefined): boolean {
	if (!c || c.dropped || c.lastAt <= 0) return false;
	const k = kindOf(c);
	return k === RELEARNING || (k === LEARNING && c.learnStep === 0);
}

/** Never answered: no card, or a new one. */
/**
 * The end of today. Anything due before it counts as due now: a wait of minutes or hours is only advice,
 * so a card you got wrong 10 minutes ago is in the list again at once.
 */
export function dayEnd(now: number): number {
	const d = new Date(now);
	d.setHours(23, 59, 59, 999);
	return d.getTime();
}

export function isNew(c: CardState | undefined): boolean {
	return !c || kindOf(c) === NEW;
}

/** The chance to recall after `days` with stability `s`. */
export function retrievability(days: number, s: number): number {
	return s <= 0 ? 0 : Math.pow(1 + (FACTOR * Math.max(days, 0)) / s, DECAY);
}

function d0raw(g: Grade): number {
	return W[4] - Math.exp(W[5] * (g - 1)) + 1;
}

function d0(g: Grade): number {
	return clamp(d0raw(g), 1, 10);
}

function first(g: Grade): [number, number] {
	return [Math.max(W[g - 1], S_MIN), d0(g)];
}

function nextDifficulty(d: number, g: Grade): number {
	return clamp(W[7] * d0raw(4) + (1 - W[7]) * (d + ((10 - d) * -(W[6] * (g - 3))) / 9), 1, 10);
}

function shortTerm(s: number, g: Grade): number {
	let inc = Math.exp(W[17] * (g - 3 + W[18])) * Math.pow(s, -W[19]);
	if (g >= 2) inc = Math.max(inc, 1);
	return Math.max(s * inc, S_MIN);
}

function recall(s: number, d: number, r: number, g: Grade): number {
	const hard = g === 2 ? W[15] : 1;
	const easy = g === 4 ? W[16] : 1;
	return Math.max(S_MIN, s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hard * easy));
}

function forget(s: number, d: number, r: number): number {
	const long = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]);
	const short = s / Math.exp(W[17] * W[18]);
	return Math.max(Math.min(long, short), S_MIN);
}

/** FSRS memory after an answer `days` after the last one. */
function stepMemory(s: number, d: number, days: number, g: Grade): [number, number] {
	if (s <= 0) return first(g);
	const nd = nextDifficulty(d, g);
	if (days < 1) return [shortTerm(s, g), nd];
	const r = retrievability(days, s);
	return [g === 1 ? forget(s, d, r) : recall(s, d, r, g), nd];
}

/** Days until recall falls to 90%. */
export function interval(s: number): number {
	return clamp(Math.round((s / FACTOR) * (Math.pow(RETENTION, 1 / DECAY) - 1)), 1, MAX_DAYS);
}

/** Spreads cards answered together over a few days, like the apps. `rnd` is 0 to 1. */
export function fuzz(days: number, rnd: number): number {
	if (days < 2.5) return days;
	const ranges: [number, number, number][] = [
		[2.5, 7, 0.15],
		[7, 20, 0.1],
		[20, Infinity, 0.05],
	];
	let delta = 1;
	for (const [start, end, f] of ranges) delta += f * Math.max(Math.min(days, end) - start, 0);
	let lo = Math.round(days - delta);
	const hi = Math.min(Math.round(days + delta), MAX_DAYS);
	lo = Math.min(Math.max(2, lo), hi);
	return Math.min(Math.floor(rnd * (hi - lo + 1) + lo), MAX_DAYS);
}

/** Java's String.hashCode, so the seed is the same as on the phone. */
export function javaHash(s: string): number {
	let h = 0;
	for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
	return h;
}

const MASK48 = (BigInt(1) << BigInt(48)) - BigInt(1);
const MULT = BigInt(0x5deece66d);

/** `java.util.Random(seed).nextDouble()`, exactly, so the fuzz picks the same day as the apps. */
export function javaRandomDouble(seed: bigint): number {
	let x = (seed ^ MULT) & MASK48;
	const next = (bits: number) => {
		x = (x * MULT + BigInt(0xb)) & MASK48;
		return Number(x >> BigInt(48 - bits));
	};
	const hi = next(26);
	const lo = next(27);
	return (hi * 2 ** 27 + lo) / 2 ** 53;
}

/** The apps' fuzz seed: `Random(id.hashCode() * 31L + now / DAY).nextDouble()`. */
export function appRandom(id: string, now: number): number {
	return javaRandomDouble(BigInt(javaHash(id)) * BigInt(31) + BigInt(Math.floor(now / DAY)));
}

/** The card after an answer. It never changes the card it is given. */
export function answer(card: CardState | undefined, id: string, g: Grade, now: number, rnd: () => number = () => appRandom(id, now)): CardState {
	const c = card ?? newCard(id, now);
	const kind = kindOf(c);
	const firstAt = c.firstAt > 0 ? c.firstAt : now;
	let s0 = c.stability;
	let dd = c.difficulty;
	if (s0 <= 0 && kind !== NEW) {
		s0 = OLD_STABILITY[clamp(c.step - 1, 0, 6)];
		dd = 5;
	}
	let s: number;
	let d: number;
	if (kind === NEW) [s, d] = first(g);
	else {
		const last = c.lastAt > 0 ? c.lastAt : c.due - Math.trunc(s0 * DAY);
		[s, d] = stepMemory(s0, dd, Math.floor(Math.max(0, now - last) / DAY), g);
	}
	const base: CardState = { ...c, id, stability: s, difficulty: d, lastAt: now, firstAt, buriedUntil: 0 };
	const review = (): CardState => ({ ...base, state: REVIEW, learnStep: 0, step: c.step + 1, due: now + fuzz(interval(s), rnd()) * DAY });

	if (kind === NEW || kind === LEARNING) {
		const at = kind === NEW ? 0 : c.learnStep;
		if (g === 1) return { ...base, state: LEARNING, learnStep: 0, due: now + LEARN_STEPS[0] };
		if (at + 1 >= LEARN_STEPS.length) return review();
		return { ...base, state: LEARNING, learnStep: at + 1, due: now + LEARN_STEPS[at + 1] };
	}
	if (kind === RELEARNING) {
		if (g === 1) return { ...base, learnStep: 0, due: now + RELEARN };
		return review();
	}
	if (g === 1) return { ...base, state: RELEARNING, learnStep: 0, lapses: c.lapses + 1, due: now + RELEARN };
	return review();
}

/** The wait each answer would give, in days (a part of a day for minutes), for the button tooltips. */
export function preview(card: CardState | undefined, id: string, now: number): Record<Grade, number> {
	const out = {} as Record<Grade, number>;
	for (const g of [1, 2, 3, 4] as Grade[]) out[g] = (answer(card, id, g, now, () => 0.5).due - now) / DAY;
	return out;
}

/** A saved card from version 0.4 or older (FSRS-5, its own shape), in the apps' shape. Others as they are. */
export function upgradeCard(id: string, raw: unknown): CardState {
	const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
	const n = (k: string) => (typeof o[k] === "number" && isFinite(o[k]) ? o[k] : 0);
	const recent = Array.isArray(o.recent) ? o.recent.filter((r): r is string => typeof r === "string") : [];
	if (typeof o.state === "number") {
		return { ...newCard(id, n("due")), ...(o as Partial<CardState>), id: typeof o.id === "string" && o.id ? o.id : id, recent };
	}
	const reps = n("reps");
	const last = n("last");
	if (reps <= 0) return { ...newCard(id, n("due")), recent };
	return {
		id,
		due: n("due"),
		step: reps,
		dropped: false,
		stability: n("stability"),
		difficulty: n("difficulty"),
		lastAt: last,
		state: REVIEW,
		learnStep: 0,
		lapses: n("lapses"),
		firstAt: last,
		buriedUntil: 0,
		chosen: true,
		recent,
	};
}

/** The card as the apps keep it: no field of this plugin's own, and the id the apps use. */
export function sharedCard(c: CardState, id: string): Omit<CardState, "recent"> {
	const { recent: _recent, ...rest } = c;
	return { ...rest, id };
}

/** "1 minute", "10 minutes", "3 hours", "1 day", "3 weeks", "2 months". */
export function daysLabel(days: number): string {
	if (days < 1 / 24) {
		const m = Math.max(1, Math.round(days * 24 * 60));
		return m === 1 ? "1 minute" : `${m} minutes`;
	}
	if (days < 1) {
		const h = Math.round(days * 24);
		return h === 1 ? "1 hour" : `${h} hours`;
	}
	const d = Math.round(days);
	if (d < 14) return d === 1 ? "1 day" : `${d} days`;
	if (d < 60) return `${Math.round(d / 7)} weeks`;
	if (d < 365) return `${Math.round(d / 30)} months`;
	const y = Math.round((d / 365) * 10) / 10;
	return y === 1 ? "1 year" : `${y} years`;
}

/** "10m", "3h", "1d", "3w", "2mo": short, for a label. */
export function shortDays(days: number): string {
	if (days < 1 / 24) return `${Math.max(1, Math.round(days * 24 * 60))}m`;
	if (days < 1) return `${Math.round(days * 24)}h`;
	const d = Math.round(days);
	if (d < 14) return `${d}d`;
	if (d < 60) return `${Math.round(d / 7)}w`;
	if (d < 365) return `${Math.round(d / 30)}mo`;
	return `${Math.round((d / 365) * 10) / 10}y`;
}

export interface QueueItem {
	path: string;
	card: CardState | undefined;
}

const isDue = (i: QueueItem, now: number) => !isNew(i.card) && !i.card!.dropped && i.card!.due <= now;
const isLater = (i: QueueItem, now: number) => !isNew(i.card) && !i.card!.dropped && i.card!.due > now;

/**
 * The topics for one session: due ones first (most overdue first), then new ones, up to n.
 * New topics come in a stable random order from the seed, so the same day gives the same picks.
 */
export function pickSession(items: QueueItem[], now: number, n: number, seed: number): QueueItem[] {
	return orderAll(items, now, seed, false).slice(0, Math.max(0, n));
}

/**
 * Every item in one list: due ones first (most overdue first), then new ones (in a seeded order), then,
 * when `later` is true, the ones not due yet (soonest first).
 */
export function orderAll(items: QueueItem[], now: number, seed: number, later: boolean): QueueItem[] {
	// The ones you missed come first: they are due only minutes after the miss, so by date they would be last.
	const due = items.filter((i) => isDue(i, now)).sort((a, b) => Number(isMissed(b.card)) - Number(isMissed(a.card)) || a.card!.due - b.card!.due);
	const fresh = shuffle(
		items.filter((i) => isNew(i.card)),
		seed,
	);
	const rest = later ? items.filter((i) => isLater(i, now)).sort((a, b) => a.card!.due - b.card!.due) : [];
	return [...due, ...fresh, ...rest];
}

/** How many topics are due now, and how many are new. */
export function counts(items: QueueItem[], now: number): { due: number; fresh: number } {
	let due = 0;
	let fresh = 0;
	for (const i of items) {
		if (isNew(i.card)) fresh++;
		else if (isDue(i, now)) due++;
	}
	return { due, fresh };
}

/** The next due time among topics already answered, or 0. */
export function nextDue(items: QueueItem[]): number {
	let next = 0;
	for (const i of items) if (!isNew(i.card) && !i.card!.dropped && (!next || i.card!.due < next)) next = i.card!.due;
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
