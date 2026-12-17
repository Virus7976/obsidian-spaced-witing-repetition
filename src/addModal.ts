// "Add a note or folder…": search your notes and folders, pick one to write about.
// A note gets the tag. A folder goes into Settings → Topics → Folders. Nothing else changes.
import { FuzzySuggestModal, setIcon, TFile, TFolder, type FuzzyMatch } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { inFolders, isTopic } from "./vaultParts";

type Pick = TFile | TFolder;

export class AddNoteModal extends FuzzySuggestModal<Pick> {
	constructor(
		private plugin: SpacedWritingPlugin,
		private foldersOnly = false,
	) {
		super(plugin.app);
		this.setPlaceholder(foldersOnly ? "Pick a folder to write about" : "Pick a note or a folder to write about");
		this.setInstructions([
			{ command: "↵", purpose: "to add it" },
			{ command: "esc", purpose: "to close" },
		]);
	}

	/** Folders and notes that are not topics yet. The open note first, then folders, then the newest notes. */
	getItems(): Pick[] {
		const s = this.plugin.settings;
		// The Obsi apps' own folder holds app data, not notes to write about.
		const skip = [s.saveFolder, this.plugin.obsiFolder, ...s.folders].filter((f) => f.trim());
		const hasNotes = (f: TFolder) => this.app.vault.getMarkdownFiles().some((n) => inFolders(n.path, [f.path]));
		const folders = this.app.vault
			.getAllLoadedFiles()
			.filter((f): f is TFolder => f instanceof TFolder && !f.isRoot() && !skip.includes(f.path) && !inFolders(f.path, skip) && !f.path.startsWith(".") && hasNotes(f))
			.sort((a, b) => a.path.localeCompare(b.path));
		if (this.foldersOnly) return folders;
		const active = this.app.workspace.getActiveFile();
		const notes = this.app.vault
			.getMarkdownFiles()
			.filter((f) => !isTopic(this.app, s, f) && !f.path.endsWith(".excalidraw.md") && !inFolders(f.path, skip))
			.sort((a, b) => (a === active ? -1 : b === active ? 1 : b.stat.mtime - a.stat.mtime));
		const first = notes[0] === active ? [notes.shift() as TFile] : [];
		return [...first, ...folders, ...notes];
	}

	getItemText(item: Pick): string {
		return item instanceof TFolder ? item.path + "/" : item.path.replace(/\.md$/, "");
	}

	renderSuggestion(match: FuzzyMatch<Pick>, el: HTMLElement) {
		super.renderSuggestion(match, el);
		if (match.item instanceof TFolder) {
			const n = match.item;
			const count = this.app.vault.getMarkdownFiles().filter((f) => inFolders(f.path, [n.path])).length;
			const flair = el.createSpan({ cls: "suggestion-flair sw-pick-flair", attr: { "aria-label": "Folder" } });
			setIcon(flair, "folder");
			flair.appendText(` ${count}`);
		}
	}

	onChooseItem(item: Pick) {
		if (item instanceof TFolder) void this.plugin.addFolder(item.path);
		else void this.plugin.addTopic(item);
	}
}
