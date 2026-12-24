// Quotes from the Obsi apps, cited with a link back to the highlight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agoLabel, firstWords, headingAt, headingPlacement, headingTarget, highlightBlockId, inlinePlacement, quoteCitation, topicLink } from "../src/cite";
import { headingLink } from "../src/text";
import { frontmatterEnd, safeSpot } from "../src/safeSpot";
import { headingFits } from "../src/text";

test("the block id is the one the Obsi apps write (HighlightContext.blockId)", () => {
	assert.equal(highlightBlockId("H-1a2B_3c4d-5e6f-7a8b-9c0d"), "hl-h1a2b3c4d5e6f7a8");
	assert.equal(highlightBlockId("abc"), "hl-abc");
});

test("a quote is cited: heading, quote, source linked to the highlight", () => {
	assert.equal(
		quoteCitation("We do not kill them before they believe. Every word is true.", "1984", "Obsi/ObsiRead/1984#^hl-abc"),
		"## We do not kill them before they believe…\n\n> We do not kill them before they believe. Every word is true.\n>\n> [[Obsi/ObsiRead/1984#^hl-abc|1984]]",
	);
	assert.equal(quoteCitation("Short line.", "Breach", ""), "## Short line.\n\n> Short line.\n>\n> Breach");
	assert.equal(quoteCitation("Two\nlines", "", ""), "## Two lines\n\n> Two\n> lines");
	assert.equal(firstWords("a [[b]] #c"), "a b c");
	// No em or en dashes anywhere in what is written.
	assert.doesNotMatch(quoteCitation("A line.", "Src", "N#^hl-a"), /[\u2013\u2014]/);
});

test("how long ago", () => {
	const now = 1_000_000_000_000;
	assert.equal(agoLabel(now - 30_000, now), "just now");
	assert.equal(agoLabel(now - 5 * 60_000, now), "5m ago");
	assert.equal(agoLabel(now - 3 * 3_600_000, now), "3h ago");
	assert.equal(agoLabel(now - 50 * 3_600_000, now), "2d ago");
});

test("a citation heading (first words and …) finds its quote again", () => {
	const quote = "We do not kill them before they believe. Every word is true, and it has to be.";
	const head = firstWords(quote);
	assert.ok(head.endsWith("…"));
	const topic = { title: quote, obsi: true };
	assert.ok(headingFits(head, topic));
	// The … taken off, or the heading typed again by hand: still the same quote.
	assert.ok(headingFits(head.replace("…", ""), topic));
	// Fewer than four words is too little to be sure.
	assert.ok(!headingFits("We do not…", topic));
	// Another quote that starts differently does not fit.
	assert.ok(!headingFits(head, { title: "We do not believe them before they kill. Every word.", obsi: true }));
	// Only quotes and words from the apps: a note's topic is not named by its first words.
	assert.ok(!headingFits(head, { title: quote }));
});

test("a topic link names the part, and a whole note with its own name is a bare link", () => {
	assert.equal(topicLink("2026-12-08_school_Heart_v1", "Chambers", "Heart: Chambers"), "[[2026-12-08_school_Heart_v1#Chambers|Chambers]]");
	assert.equal(topicLink("Heart", undefined, "Heart"), "[[Heart]]");
	assert.equal(topicLink("2026_heart", undefined, "Heart|#1"), "[[2026_heart|Heart  1]]");
});

test("a heading for Find and cite and Gather goes at the level asked, 1 to 6", () => {
	assert.equal(headingAt(3, "[[Heart]]"), "### [[Heart]]");
	assert.equal(headingAt(0, "x"), "# x");
	assert.equal(headingAt(9, "x"), "###### x");
});

test("a heading goes on lines of its own, with a blank line after words above it", () => {
	assert.deepEqual(headingPlacement("I was writing", "", "## T"), { from: 13, text: "\n\n## T\n" });
	assert.deepEqual(headingPlacement("", "A paragraph.", "## T"), { from: 0, text: "\n## T\n" });
	assert.deepEqual(headingPlacement("", "", "## T"), { from: 0, text: "## T\n" });
	assert.deepEqual(headingPlacement("  ", "", "## T"), { from: 0, text: "## T\n" });
});

test("a heading in a link is cleaned the way Obsidian cleans it, so the link works", () => {
	assert.equal(headingTarget("Pros | cons"), "Pros cons");
	assert.equal(headingTarget("C# and [F#]^2"), "C and F 2");
	assert.equal(topicLink("Heart", "Pros | cons", "Heart: Pros | cons"), "[[Heart#Pros cons|Pros   cons]]");
	assert.equal(topicLink("Heart", "Valves", "Heart: Valves"), "[[Heart#Valves|Valves]]");
	// The vault's own link maker gets the cleaned "#heading" and the words shown.
	const seen: unknown[] = [];
	const made = topicLink("Heart", "A|B", "Heart: A|B", (sub, shown) => {
		seen.push(sub, shown);
		return "LINK";
	});
	assert.equal(made, "LINK");
	assert.deepEqual(seen, ["#A B", "A B"]);
	const whole: unknown[] = [];
	topicLink("Heart", undefined, "Heart", (sub, shown) => (whole.push(sub, shown), ""));
	assert.deepEqual(whole, [undefined, undefined]);
});

test("a heading's link is read back in either link style", () => {
	assert.deepEqual(headingLink("## [[Notes/Heart#Valves|my words]]"), { file: "Heart", part: "Valves" });
	assert.deepEqual(headingLink("## [Valves](Notes/Heart.md#Valves%20and%20more)"), { file: "Heart", part: "Valves and more" });
	assert.deepEqual(headingLink("## [Heart](<Notes/My Heart.md>)"), { file: "My Heart", part: "" });
	assert.equal(headingLink("## Plain"), null);
});

test("a link goes in after the words, never over them; out of the frontmatter on a line of its own", () => {
	assert.deepEqual(inlinePlacement("[[H]]", "I read", ""), { text: " [[H]]" });
	assert.deepEqual(inlinePlacement("[[H]]", "I read ", "today"), { text: "[[H]] " });
	assert.deepEqual(inlinePlacement("[[H]]", "", ", so"), { text: "[[H]]" });
	assert.deepEqual(inlinePlacement("[[H]]", "Last line", "", true), { text: "\n\n[[H]]\n" });
});

test("nothing goes in the frontmatter or a code block", () => {
	const lines = ["---", "tags: [a]", "---", "Text", "```", "code", "```", "End"];
	assert.equal(frontmatterEnd(lines), 2);
	assert.deepEqual(safeSpot(lines, 0), { line: 7, ch: 3 });
	assert.equal(safeSpot(lines, 3), null);
	assert.deepEqual(safeSpot(lines, 5), { line: 6, ch: 3 });
	assert.equal(safeSpot(lines, 7), null);
	assert.deepEqual(safeSpot(["---", "a: 1", "---"], 1), { line: 2, ch: 3 });
	assert.equal(safeSpot(["Text", "---", "x", "---"], 2), null);
});
