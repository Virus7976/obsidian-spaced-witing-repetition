// The parts that touch the vault: which notes are topics, and saving written answers.
import { getAllTags, moment, normalizePath, TFile, TFolder, type App } from "obsidian";
import type { Settings } from "./settings";
import type { Topic } from "./view";
import { formatEntry, safeName, type Entry } from "./text";

/** "#write" from "write", "#write" or " #Write ". Lower case. */
export function tagOf(tag: string): string {
	return "#" + tag.trim().replace(/^#+/, "").toLowerCase();
}

/** Does this note carry the tag, or a tag inside it (like #write/history)? */
export function hasTag(app: App, file: TFile, tag: string): boolean {
	const cache = app.metadataCache.getFileCache(file);
	if (!cache) return false;
	const want = tagOf(tag);
	return (getAllTags(cache) ?? []).some((t) => {
		const l = t.toLowerCase();
		return l === want || l.startsWith(want + "/");
	});
}

/** Every topic note. Notes in the answers folder never count, so saved answers are not topics. */
export function topicFiles(app: App, s: Settings): TFile[] {
	if (tagOf(s.tag) === "#") return [];
	const skip = s.saveTo !== "off" && s.saveFolder.trim() ? normalizePath(s.saveFolder) + "/" : null;
	return app.vault.getMarkdownFiles().filter((f) => (!skip || !f.path.startsWith(skip)) && hasTag(app, f, s.tag));
}

/**
 * Adds the tag to the note's properties, or takes it away. Returns true when it is a topic after.
 * A tag written in the text stays: only the note's own text can change that.
 */
export async function toggleTopic(app: App, file: TFile, tag: string): Promise<boolean> {
	const want = tagOf(tag).slice(1);
	let added = false;
	await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
		const raw = fm.tags;
		const list = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? raw.split(/[,\s]+/).filter(Boolean) : [];
		const has = list.some((t) => t.replace(/^#/, "").toLowerCase() === want);
		if (has) {
			const next = list.filter((t) => t.replace(/^#/, "").toLowerCase() !== want);
			if (next.length) fm.tags = next;
			else delete fm.tags;
		} else {
			fm.tags = [...list, want];
			added = true;
		}
	});
	return added;
}

/** Makes the folder and the folders above it. */
async function ensureFolder(app: App, path: string) {
	if (!path || path === "/" || path === ".") return;
	const found = app.vault.getAbstractFileByPath(path);
	if (found instanceof TFolder) return;
	const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
	await ensureFolder(app, parent);
	await app.vault.createFolder(path);
}

export interface Answer {
	topic: Topic;
	prompt: string;
	answer: string;
	grade: string;
	next: string;
	ai?: string;
}

/** Where an answer goes, or null when answers are not saved. */
export function answerPath(s: Settings, topic: Topic, now = moment()): string | null {
	const folder = s.saveFolder.trim();
	const join = (name: string) => normalizePath((folder ? folder + "/" : "") + name + ".md");
	if (s.saveTo === "day") return join(now.format(s.dayFormat.trim() || "YYYY-MM-DD"));
	if (s.saveTo === "topic") return join(safeName(topic.title));
	return null;
}

/** Adds the answer to the end of its note, and makes the note when it is not there. Returns the path. */
export async function saveAnswer(app: App, s: Settings, a: Answer): Promise<string | null> {
	const now = moment();
	const path = answerPath(s, a.topic, now);
	if (!path) return null;
	const link = a.topic.file ? app.fileManager.generateMarkdownLink(a.topic.file, path) : `**${a.topic.title}**`;
	const entry: Entry = {
		heading: s.saveTo === "day" ? `${link} · ${now.format("HH:mm")}` : now.format("YYYY-MM-DD HH:mm"),
		prompt: a.prompt,
		answer: a.answer,
		grade: a.grade,
		next: a.next,
		ai: a.ai,
	};
	const text = formatEntry(entry);
	const existing = app.vault.getAbstractFileByPath(path);
	if (existing instanceof TFile) {
		await app.vault.process(existing, (d) => (d.trimEnd() ? d.trimEnd() + "\n\n" : "") + text);
	} else {
		const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
		await ensureFolder(app, dir);
		const head = s.saveTo === "topic" ? `Written answers for ${link}.\n\n` : "";
		await app.vault.create(path, head + text);
	}
	return path;
}
