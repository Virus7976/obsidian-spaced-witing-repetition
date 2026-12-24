// When a topic is next due, in plain words, for a row's tooltip and the topic picker.
import { DAY, daysLabel, isNew, type CardState } from "./fsrs";

/** "today", "tomorrow" or "Tue, 29 Dec": the day `at` falls on, seen from `now`. */
export function dayName(at: number, now = Date.now()): string {
	const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
	const days = Math.round((start(at) - start(now)) / DAY);
	if (days <= 0) return "today";
	if (days === 1) return "tomorrow";
	return new Date(at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** "New", "Due now", or "Due in 3 days (Tue, 29 Dec)". `dayEnd`: the end of today, when due counts as now. */
export function dueText(card: CardState | undefined, dayEnd: number, now = Date.now()): string {
	if (!card || isNew(card)) return "New";
	if (card.dropped) return "Not coming up";
	if (card.due <= dayEnd) return "Due now";
	const name = dayName(card.due, now);
	return name === "tomorrow" ? "Due tomorrow" : `Due in ${daysLabel((card.due - now) / DAY)} (${name})`;
}
