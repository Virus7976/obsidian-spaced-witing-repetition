// The quote at the cursor: the shape Clips, Reel and the Obsi apps write, read so it can be reviewed here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteAt, quoteCard } from "../src/quoteAt";
import { quoteCitation } from "../src/cite";

const lines = (s: string) => s.split("\n");

// An ObsiTube movie quote as Reel and the app write it: quote, time link, your note, context, block id.
const FILM = lines(
	[
		"# Heat",
		"",
		"> ==🟡Don't let yourself get attached to anything==",
		"> ==you are not willing to walk out on.==",
		"> [1:12:05](<obsitube://movie/949?t=4325>)",
		"",
		"Neil's rule. #rules #film",
		"",
		"> [!context] The rule",
		"> Neil tells Eady how he lives.",
		"",
		"^hl-abc123",
		"",
		"Something else entirely.",
	].join("\n"),
);

test("a film quote: the words only, on each line of the quote, the note or the context", () => {
	const want = { text: "Don't let yourself get attached to anything\nyou are not willing to walk out on.", source: "" };
	for (const at of [2, 3, 4, 6, 8, 9, 11]) assert.deepEqual(quoteAt(FILM, at), want, `line ${at}`);
});

test("not a quote: a heading, a line past the clip's block id, a far paragraph", () => {
	assert.equal(quoteAt(FILM, 0), null);
	assert.equal(quoteAt(FILM, 13), null);
	assert.equal(quoteAt(lines("> ==A quote here==\n\nOne.\n\nTwo."), 4), null);
	assert.equal(quoteAt(lines("Just words."), 0), null);
	assert.equal(quoteAt(lines("> ==A quote here==\n## Next part"), 1), null);
});

test("a book highlight from ObsiRead or Clips: the link back goes", () => {
	const note = lines("> ==🔵It was a bright cold day in April.== [↗](obsiread://book/1?w=10)\n\nGood opening. #books\n\n^hl-x1");
	assert.deepEqual(quoteAt(note, 2), { text: "It was a bright cold day in April.", source: "" });
});

test("the older ObsiTube shape: dot without marks, a dash and time under it", () => {
	assert.deepEqual(quoteAt(lines("> 🟡 I'll be back.\n> — 1:02:03"), 0), { text: "I'll be back.", source: "" });
});

test("this plugin's own citation: the last line is the source", () => {
	const cite = lines(quoteCitation("We do not kill them before they believe.", "1984", "Obsi/ObsiRead/1984#^hl-abc"));
	assert.deepEqual(quoteAt(cite, 2), { text: "We do not kill them before they believe.", source: "1984" });
});

test("a quote callout and a Cards.md source line", () => {
	assert.deepEqual(quoteAt(lines("> [!quote] Marcus\n> The obstacle is the way."), 1), { text: "The obstacle is the way.", source: "" });
	assert.deepEqual(quoteAt(lines("> Know thyself.\n— Socrates"), 0), { text: "Know thyself.", source: "Socrates" });
});

test("a context callout alone is not a quote", () => {
	assert.equal(quoteAt(lines("Some words.\n\n> [!context] About\n> Only context."), 3), null);
});

test("the card it becomes has the id the list reads back", () => {
	assert.deepEqual(quoteCard({ text: "Know thyself.", source: "Socrates" }), { id: "obsi:know thyself.", word: "Know thyself." });
	assert.deepEqual(quoteCard({ text: "Two\nlines", source: "" }), { id: "obsi:two lines", word: "Two lines" });
	assert.equal(quoteCard({ text: "ab", source: "" }), null);
});
