import { test } from "node:test";
import assert from "node:assert/strict";
import { dayName, dueText } from "../src/when";
import { DAY, newCard, REVIEW } from "../src/fsrs";

const now = new Date(2026, 11, 23, 14, 0).getTime();
const end = new Date(2026, 11, 23, 23, 59, 59, 999).getTime();

test("dayName says today, tomorrow, or the day", () => {
	assert.equal(dayName(now + 60000, now), "today");
	assert.equal(dayName(now - 3 * DAY, now), "today");
	assert.equal(dayName(now + DAY, now), "tomorrow");
	assert.notEqual(dayName(now + 5 * DAY, now), "tomorrow");
	assert.match(dayName(now + 5 * DAY, now), /28/);
});

test("dueText: new, due now, tomorrow, later with the day", () => {
	assert.equal(dueText(undefined, end, now), "New");
	const answered = { ...newCard("a", now), lastAt: now - 10 * DAY, state: REVIEW };
	assert.equal(dueText({ ...answered, due: now - DAY }, end, now), "Due now");
	// Due later today counts as now: a wait of hours is only advice.
	assert.equal(dueText({ ...answered, due: now + 3600000 }, end, now), "Due now");
	assert.equal(dueText({ ...answered, due: now + DAY }, end, now), "Due tomorrow");
	assert.match(dueText({ ...answered, due: now + 3 * DAY }, end, now), /^Due in 3 days \(.+\)$/);
	assert.equal(dueText({ ...answered, due: now + 3 * DAY, dropped: true }, end, now), "Not coming up");
});
