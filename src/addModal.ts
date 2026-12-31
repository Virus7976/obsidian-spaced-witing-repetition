// "Add a note or folder…": search your notes and folders, pick one to write about.
// A note gets the tag. A folder goes into Settings → Topics → Folders. Nothing else changes.
// The folders you added from last time, and the notes in them, come first next time.
import { FuzzySuggestModal, setIcon, TFile, TFolder, type FuzzyMatch } from "obsidian";
import type SpacedWritingPlugin from "./main";
import { inFolders, isTopic } from "./vaultParts";
import { agoLabel } from "./cite";
import { parentOf, recentFirst, recentRank, rememberFolder } from "./recent";
import { pickerKeys } from "./pickerKeys";
import { focusBack } from "./focusBack";

type Pick = TFile | TFolder;

export class AddNoteModal extends FuzzySuggestModal<Pick> {
	constructor(
		private plugin: SpacedWritingPlugin,
		private foldersOnly = false,
	) {
		super(plugin.app);
		this.setPlaceholder(foldersOnly ? "Pick a folder to write about" : "Pick a note or a folder to write about");
		this.setInstructions(pickerKeys("add it"));
		this.emptyStateText = "No note or folder matches. Try fewer letters.";
	}

	/**
	 * Folders and notes that are not topics yet. The open note first, then the folders you added from last time
	 * with their newest notes, then the other folders, then the other newest notes.
	 */
	getItems(): Pick[] {
		const s = this.plugin.settings;
		// The Obsi apps' own folder holds app data, not notes to write about.
		const skip = [s.saveFolder, this.plugin.obsiFolder, ...s.folders].filter((f) => f.trim());
		const hasNotes = (f: TFolder) => this.app.vault.getMarkdownFiles().some((n) => inFolders(n.path, [f.path]));
		const folders = this.app.vault
			.getAllLoadedFiles()
			.filter((f): f is TFolder => f instanceof TFolder && !f.isRoot() && !skip.includes(f.path) && !inFolders(f.path, skip) && !f.path.startsWith(".") && hasNotes(f))
			.sort((a, b) => a.path.localeCompare(b.path));
		const recent = s.addRecent;
		if (this.foldersOnly) return recentFirst(folders, (f) => recentRank(f.path, true, recent));
		const active = this.app.workspace.getActiveFile();
		const notes = this.app.vault
			.getMarkdownFiles()
			.filter((f) => !isTopic(this.app, s, f) && !f.path.endsWith(".excalidraw.md") && !inFolders(f.path, skip))
			.sort((a, b) => (a === active ? -1 : b === active ? 1 : b.stat.mtime - a.stat.mtime));
		const first = notes[0] === active ? [notes.shift() as TFile] : [];
		const rest = [...folders, ...notes];
		// A recent folder, then the notes in it, then the next recent folder.
		const rank = (p: Pick) => {
			const r = recentRank(p.path, p instanceof TFolder, recent);
			return p instanceof TFolder ? r * 2 : r * 2 + 1;
		};
		return [...first, ...recentFirst(rest, rank)];
	}

	getItemText(item: Pick): string {
		return item instanceof TFolder ? item.path + "/" : item.path.replace(/\.md$/, "");
	}

	renderSuggestion(match: FuzzyMatch<Pick>, el: HTMLElement) {
		const item = match.item;
		// Obsidian's own two-line row: the name, then how many notes, or when the note was last changed.
		el.addClass("mod-complex");
		const content = el.createDiv({ cls: "suggestion-content" });
		super.renderSuggestion(match, content.createDiv({ cls: "suggestion-title" }));
		const recent = recentRank(item.path, item instanceof TFolder, this.plugin.settings.addRecent) < Infinity;
		const note =
			item instanceof TFolder
				? recent
					? "You added from here"
					: ""
				: item === this.app.workspace.getActiveFile()
					? "Open now"
					: `Changed ${agoLabel(item.stat.mtime)}`;
		if (note) content.createDiv({ cls: "suggestion-note", text: note });
		if (item instanceof TFolder) {
			const n = match.item;
			const count = this.app.vault.getMarkdownFiles().filter((f) => inFolders(f.path, [n.path])).length;
			const flair = el.createSpan({ cls: "suggestion-flair sw-pick-flair", attr: { "aria-label": "Folder" } });
			setIcon(flair, "folder");
			flair.appendText(` ${count}`);
		}
	}

	onChooseItem(item: Pick) {
		const s = this.plugin.settings;
		s.addRecent = rememberFolder(s.addRecent, item instanceof TFolder ? item.path : parentOf(item.path));
		this.plugin.saveSoon();
		if (item instanceof TFolder) void this.plugin.addFolder(item.path);
		else void this.plugin.addTopic(item);
	}

	onClose() {
		super.onClose();
		focusBack(this.app);
	}
}
