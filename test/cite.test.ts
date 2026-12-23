// Quotes from the Obsi apps, cited with a link back to the highlight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agoLabel, firstWords, highlightBlockId, quoteCitation } from "../src/cite";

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
