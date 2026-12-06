// Small text helpers. No Obsidian parts, so they can be tested on their own.

/** A short, stable id for a text (two 32-bit FNV-style hashes). */
export function hashId(text: string): string {
	let a = 0x811c9dc5;
	let b = 0x01000193 ^ text.length;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		a = Math.imul(a ^ c, 0x01000193) >>> 0;
		b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
		b ^= b >>> 15;
	}
	return a.toString(36) + b.toString(36);
}

/** The note's own words: no front matter, no comments. */
export function noteBody(md: string): string {
	return md
		.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(\r?\n|$)/, "")
		.replace(/%%[\s\S]*?%%/g, "")
		.replace(/<!--[\s\S]*?-->/g, "")
		.trim();
}

/**
 * The note made short for AI: no images, links as plain words, less space. Cut at `max` letters,
 * at the end of a sentence when it can be.
 */
export function forAi(md: string, max: number): string {
	const flat = noteBody(md)
		.replace(/!\[\[[^\]]*\]\]/g, "")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
		.replace(/\[\[([^\]]*)\]\]/g, "$1")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/[ \t]+/g, " ")
		.replace(/\n{2,}/g, "\n")
		.trim();
	return cut(flat, max);
}

/** At most `max` letters, cut at a sentence or word end, with "…" when cut. */
export function cut(text: string, max: number): string {
	if (text.length <= max) return text;
	const part = text.slice(0, max);
	const dot = Math.max(part.lastIndexOf(". "), part.lastIndexOf(".\n"));
	const at = dot > max * 0.6 ? dot + 1 : part.lastIndexOf(" ") > max * 0.6 ? part.lastIndexOf(" ") : max;
	return part.slice(0, at).trimEnd() + "…";
}

/** "1 topic", "3 topics". */
export function plural(n: number, word: string): string {
	return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export interface Entry {
	/** The heading words, like "[[Topic]] · 14:05". */
	heading: string;
	prompt: string;
	answer: string;
	grade: string;
	next: string;
	/** AI's short check, when it was asked. */
	ai?: string;
}

/** One written answer, as markdown for a note. */
export function formatEntry(e: Entry): string {
	const lines = [`## ${e.heading}`, `> [!question] ${e.prompt.replace(/\n/g, " ")}`, "", e.answer.trim() || "_(nothing written)_", ""];
	if (e.ai) lines.push(e.ai.split("\n").map((l) => "> " + l).join("\n").replace(/^> /, "> [!check]- AI check\n> "), "");
	lines.push(`*${e.grade} · next in ${e.next}*`, "");
	return lines.join("\n");
}

/** A file name with no letters that are not allowed in a file name. */
export function safeName(name: string): string {
	return name.replace(/[\\/:*?"<>|#^[\]]/g, "-").replace(/\s+/g, " ").trim() || "Untitled";
}
