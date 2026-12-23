// The parts that touch the vault: which notes are topics, and putting a question into the note you write in.
import { getAllTags, MarkdownView, moment, normalizePath, TFile, TFolder, type App, type Editor } from "obsidian";
import type { Settings } from "./settings";
import type { Topic } from "./view";
import { questionBlock, safeName } from "./text";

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

/** Does this note carry any of these tags? */
export function hasAnyTag(app: App, file: TFile, tags: string[]): boolean {
	return tags.some((t) => tagOf(t) !== "#" && hasTag(app, file, t));
}

/** Is the note inside one of these folders, at any depth? */
export function inFolders(path: string, folders: string[]): boolean {
	return folders.some((f) => {
		const p = normalizePath(f);
		return p !== "/" && !!p && path.startsWith(p + "/");
	});
}

/**
 * A topic: a note with the tag, or a note in a folder you added. Notes in the writing folder never
 * count, so what you write is not a topic. Excalidraw drawings never count.
 */
export function isTopic(app: App, s: Settings, file: TFile): boolean {
	if (file.extension !== "md" || file.path.endsWith(".excalidraw.md")) return false;
	// A template carries the tag for the notes made from it, but is not a topic itself.
	if (inFolders(file.path, templateFolders(app))) return false;
	if (s.saveFolder.trim() && inFolders(file.path, [s.saveFolder])) return false;
	return inFolders(file.path, s.folders) || hasAnyTag(app, file, s.tags);
}

/** The template folders of Templater and of the core Templates plugin. "Templates" when neither is set. */
export function templateFolders(app: App): string[] {
	const a = app as unknown as {
		plugins?: { plugins?: Record<string, { settings?: { templates_folder?: unknown } } | undefined> };
		internalPlugins?: { plugins?: Record<string, { enabled?: boolean; instance?: { options?: { folder?: unknown } } } | undefined> };
	};
	const core = a.internalPlugins?.plugins?.templates;
	const found = [a.plugins?.plugins?.["templater-obsidian"]?.settings?.templates_folder, core?.enabled ? core.instance?.options?.folder : undefined];
	const set = found.filter((f): f is string => typeof f === "string" && !!f.trim() && f.trim() !== "/").map((f) => normalizePath(f.trim()));
	// None set: "Templates", where the template is made.
	return set.length ? set : ["Templates"];
}

/** Is Templater on in this vault? */
export function hasTemplater(app: App): boolean {
	return !!(app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins?.["templater-obsidian"];
}

/** The picture a note starts with, as a link a page can show. Null when it starts with words. */
export function cueImage(app: App, file: TFile): string | null {
	const cache = app.metadataCache.getFileCache(file);
	const first = cache?.sections?.find((s) => s.type !== "yaml");
	const embed = cache?.embeds?.[0];
	if (!first || !embed || embed.position.start.offset > first.position.end.offset) return null;
	const dest = app.metadataCache.getFirstLinkpathDest(embed.link, file.path);
	return dest && /^(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(dest.extension) ? app.vault.getResourcePath(dest) : null;
}

/** Every topic note. */
export function topicFiles(app: App, s: Settings): TFile[] {
	return app.vault.getMarkdownFiles().filter((f) => isTopic(app, s, f));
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
/** Makes the folder and the folders above it, when they are not there. */
export async function ensureFolder(app: App, path: string) {
	if (!path || path === "/" || path === ".") return;
	const found = app.vault.getAbstractFileByPath(path);
	if (found instanceof TFolder) return;
	const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
	await ensureFolder(app, parent);
	await app.vault.createFolder(path);
}

/** The note for "one note a day" or "one note a topic". Null for "the note you have open". */
export function notePath(s: Settings, topic: Topic | null, now = moment()): string | null {
	const folder = s.saveFolder.trim();
	const join = (name: string) => normalizePath((folder ? folder + "/" : "") + name + ".md");
	if (s.writeIn === "day") return join(now.format(s.dayFormat.trim() || "YYYY-MM-DD"));
	if (s.writeIn === "topic" && topic) return join(safeName(topic.title));
	return null;
}

/** The editor that shows this file, opening it when it is not open. */
async function editorFor(app: App, file: TFile): Promise<MarkdownView> {
	const ws = app.workspace;
	const open = ws.getLeavesOfType("markdown").find((l) => l.view instanceof MarkdownView && l.view.file === file);
	const leaf = open ?? ws.getLeaf(false);
	if (!open) await leaf.openFile(file);
	await ws.revealLeaf(leaf);
	ws.setActiveLeaf(leaf, { focus: true });
	if (!(leaf.view instanceof MarkdownView)) throw new Error("The note did not open.");
	return leaf.view;
}

/** The note you were last writing in, when it is not the topic itself (that would show the answer). */
function openNote(app: App, topic: Pick<Topic, "file">): MarkdownView | null {
	const ws = app.workspace;
	const active = ws.getActiveViewOfType(MarkdownView);
	const recent = ws.getMostRecentLeaf();
	const view = active ?? (recent?.view instanceof MarkdownView ? recent.view : null);
	if (!view?.file || (topic.file && view.file === topic.file)) return null;
	return view;
}

/**
 * Puts the question into the note you write in. In the note you have open it goes at the cursor.
 * In a note a day or a topic it goes at the end. Returns the note and the question's first line.
 */
export async function insertQuestion(app: App, s: Settings, topic: Topic, prompt: string): Promise<{ file: TFile; marker: string }> {
	let view = s.writeIn === "open" ? openNote(app, topic) : null;
	let atEnd = false;
	if (!view) {
		// No note open (or only the topic itself): use today's note in the folder.
		const path = notePath(s, topic) ?? notePath({ ...s, writeIn: "day" }, topic) ?? "";
		const found = app.vault.getAbstractFileByPath(path);
		let note: TFile;
		if (found instanceof TFile) note = found;
		else {
			await ensureFolder(app, path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
			note = await app.vault.create(path, "");
		}
		view = await editorFor(app, note);
		atEnd = true;
	} else if (view.file) {
		await editorFor(app, view.file);
	}
	const file = view.file;
	if (!file) throw new Error("The note did not open.");
	const link = topic.file ? app.fileManager.generateMarkdownLink(topic.file, file.path) : `**${topic.title}**`;
	const block = questionBlock(prompt, link);
	putBlock(view.editor, block, atEnd);
	return { file, marker: block.split("\n")[0] };
}

/**
 * Puts a heading that links to a film into the note you write in, with the cursor under it. The
 * quote the question is about goes under it. The same places as a question: after the line you are on, or at the end of today's note.
 */
export async function insertFilmHeading(app: App, s: Settings, film: TFile, title: string, quote = ""): Promise<TFile> {
	let view = s.writeIn === "open" ? openNote(app, { file: film }) : null;
	let atEnd = false;
	if (!view) {
		const path = notePath({ ...s, writeIn: "day" }, null) ?? "";
		const found = app.vault.getAbstractFileByPath(path);
		let note: TFile;
		if (found instanceof TFile) note = found;
		else {
			await ensureFolder(app, path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
			note = await app.vault.create(path, "");
		}
		view = await editorFor(app, note);
		atEnd = true;
	} else if (view.file) view = await editorFor(app, view.file);
	const file = view.file;
	if (!file) throw new Error("The note did not open.");
	// After the whole line, so a sentence is never cut in two.
	const at = view.editor.getCursor().line;
	view.editor.setCursor({ line: at, ch: view.editor.getLine(at).length });
	putBlock(view.editor, `## ${app.fileManager.generateMarkdownLink(film, file.path, "", title)}\n${quote ? `\n${quote}\n` : ""}`, atEnd);
	return file;
}

/** Opens the note at the last heading that links to this film. False when that heading is gone. */
export async function openFilmHeading(app: App, path: string, film: TFile): Promise<boolean> {
	const file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) return false;
	const text = await liveText(app, file);
	const isIt = (l: string) => {
		const link = /^#{1,6}\s.*?(?:\[\[([^\]|#]+)|\]\(<?([^)>#]+))/.exec(l);
		if (!link) return false;
		let target = link[1] ?? link[2];
		try {
			target = decodeURIComponent(target);
		} catch {
			// A "%" in the name, not an escape: use it as it is.
		}
		return app.metadataCache.getFirstLinkpathDest(target, file.path) === film;
	};
	const line = text.split("\n").map(isIt).lastIndexOf(true);
	if (line < 0) return false;
	const view = await editorFor(app, file);
	const pos = { line, ch: view.editor.getLine(line).length };
	view.editor.setCursor(pos);
	view.editor.scrollIntoView({ from: pos, to: pos }, true);
	return true;
}

/** Puts the block on its own lines, at the cursor or at the end, and leaves the cursor under it. */
function putBlock(editor: Editor, block: string, atEnd: boolean) {
	const cur = atEnd ? { line: editor.lastLine(), ch: editor.getLine(editor.lastLine()).length } : editor.getCursor();
	const line = editor.getLine(cur.line);
	const before = line.slice(0, cur.ch).trim() ? "\n\n" : cur.line > 0 && editor.getLine(cur.line - 1).trim() && !line.trim() ? "\n" : "";
	editor.replaceRange(before + block, cur);
	const lines = (before + block).split("\n");
	const end = { line: cur.line + lines.length - 1, ch: lines.length === 1 ? cur.ch + lines[0].length : lines[lines.length - 1].length };
	editor.setCursor(end);
	editor.scrollIntoView({ from: end, to: end }, true);
	editor.focus();
}

/** The text of a note: from its open editor when it is open (it may not be saved yet). */
export async function liveText(app: App, file: TFile): Promise<string> {
	const open = app.workspace.getLeavesOfType("markdown").map((l) => l.view).find((v): v is MarkdownView => v instanceof MarkdownView && v.file === file);
	return open ? open.editor.getValue() : app.vault.read(file);
}

/** Changes a note: in its open editor when it is open, so undo works and nothing is lost. */
export async function changeText(app: App, file: TFile, fn: (text: string) => string) {
	const open = app.workspace.getLeavesOfType("markdown").map((l) => l.view).find((v): v is MarkdownView => v instanceof MarkdownView && v.file === file);
	if (open) {
		const before = open.editor.getValue();
		const after = fn(before);
		if (after === before) return;
		// Only the part that changed: the whole text set again would move your cursor to the top.
		let start = 0;
		while (start < before.length && start < after.length && before[start] === after[start]) start++;
		let end = 0;
		while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
		const ed = open.editor;
		ed.replaceRange(after.slice(start, after.length - end), ed.offsetToPos(start), ed.offsetToPos(before.length - end));
	} else await app.vault.process(file, fn);
}
