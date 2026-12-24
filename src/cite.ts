// Quotes from the Obsi apps, cited so your note links back to them. No Obsidian parts, so it can be tested on its own.
//
// An Obsi app ends every highlight in its note with a block id made from the highlight's own id
// (obsi-core HighlightContext.blockId): "hl-" and the id in lower case, letters and numbers only, at most 16.
// A highlight picked to memorize carries that id (PickedHighlight.id), so its place in the vault can be found.

/** The block id an Obsi app gives a highlight in its note: "hl-abc123". */
export function highlightBlockId(id: string): string {
	return "hl-" + id.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 16);
}

/** The first words of a quote, for a heading: at most `max` words, with "…" when cut. */
export function firstWords(text: string, max = 8): string {
	const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
	const head = words.slice(0, max).join(" ").replace(/[[\]|#^]/g, " ").replace(/\s+/g, " ").trim();
	return words.length > max ? head.replace(/[.,;:!?]+$/, "") + "…" : head;
}

/**
 * What goes into your note to write about a quote: a heading with its first words, the quote, and who said it or
 * where it is from, linked to the highlight in its note when `link` (a vault link, like "Note#^hl-abc") is known.
 * The source is the quote's last line, after an empty quote line, so it reads as its own line in any view.
 */
export function quoteCitation(quote: string, source: string, link: string): string {
	const lines = quote.replace(/\r/g, "").trim().split(/\n+/).map((l) => "> " + l.trim());
	const name = source.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();
	const cite = link ? `[[${link}|${name || "Source"}]]` : name;
	return [`## ${firstWords(quote)}`, "", ...lines, ...(cite ? [">", `> ${cite}`] : [])].join("\n");
}

/**
 * A heading as a link's target, the way Obsidian writes it: "|", "#", "^", "[" and "]" would end or break the link, so
 * each is a space, and spaces run together. Obsidian finds "Pros | cons" by "Pros cons".
 */
export function headingTarget(part: string): string {
	return part.replace(/[|#^[\]]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * A link to a topic: "[[Heart#Chambers|Chambers]]", or "[[Heart]]" for a whole note. `name` is shown when it is not
 * the link itself. `make` builds the link the vault's way (Obsidian's generateMarkdownLink: a path when two notes
 * share the name, a Markdown link when links are set to that), from the "#heading" part and the words shown.
 */
export function topicLink(basename: string, part: string | undefined, name: string, make?: (sub: string | undefined, shown: string | undefined) => string): string {
	const shown = (part ?? name).replace(/[[\]|#]/g, " ").trim();
	const head = part ? headingTarget(part) : "";
	const target = `${basename}${head ? `#${head}` : ""}`;
	const alias = shown && shown !== target ? shown : undefined;
	if (make) return make(head ? `#${head}` : undefined, alias);
	return `[[${target}${alias ? `|${alias}` : ""}]]`;
}

/**
 * A link put in at the cursor, inside your sentence: a space before it after a word, and one after it before a word.
 * `own`: on a line of its own instead, after a blank line (moved out of the frontmatter or a code block).
 */
export function inlinePlacement(link: string, before: string, after: string, own = false): { text: string } {
	if (own) return { text: `${before.trim() ? "\n\n" : ""}${link}\n` };
	const pad = before && !/\s$/.test(before) ? " " : "";
	const tail = after && !/^[\s.,;:!?)\]]/.test(after) ? " " : "";
	return { text: pad + link + tail };
}

/** A heading at `level` (1 to 6): "## text". */
export function headingAt(level: number, text: string): string {
	return `${"#".repeat(Math.max(1, Math.min(6, level)))} ${text}`;
}

/** "2h ago", "3d ago": how long since `at`. */
export function agoLabel(at: number, now = Date.now()): string {
	const m = Math.max(0, Math.round((now - at) / 60000));
	if (m < 60) return m <= 1 ? "just now" : `${m}m ago`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h}h ago`;
	return `${Math.round(h / 24)}d ago`;
}

/**
 * Where a heading goes at the cursor: after the cursor's line when it has words, with a blank line above it when
 * the line before has words (the way Clips and Reel put a quote in). Returns what replaces the line from `from` to
 * its end; the cursor goes at the end of the text, under the heading, ready to write.
 */
export function headingPlacement(line: string, prev: string, head: string): { from: number; text: string } {
	if (line.trim()) return { from: line.length, text: `\n\n${head}\n` };
	return { from: 0, text: `${prev.trim() ? "\n" : ""}${head}\n` };
}
