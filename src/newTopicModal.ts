// "New topic note": asks for a name and says which template it uses, then makes the note.
// Nothing is made until you click Create (or press Enter).
import { Modal } from "obsidian";
import type SpacedWritingPlugin from "./main";

export class NewTopicModal extends Modal {
	constructor(private plugin: SpacedWritingPlugin) {
		super(plugin.app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle("New topic note");
		const template = this.plugin.newNoteTemplate();
		const tag = "#" + this.plugin.tagName();
		contentEl.createEl("p", {
			cls: "sw-muted",
			text: template ? `It uses your template "${template.basename}", and gets ${tag}.` : `No template is set, so it is an empty note with ${tag}. Pick a template in Settings → Topics → New topic notes.`,
		});
		const input = contentEl.createEl("input", { attr: { type: "text", placeholder: "Name, like The heart", "aria-label": "Name of the new note" } });
		input.addClass("sw-new-topic-name");
		const row = contentEl.createDiv({ cls: "modal-button-container" });
		const other = row.createEl("button", { cls: "mod-muted", text: "Use a note I have…", attr: { type: "button" } });
		other.addEventListener("click", () => {
			this.close();
			this.plugin.openAdd();
		});
		row.createEl("button", { text: "Cancel", attr: { type: "button" } }).addEventListener("click", () => this.close());
		const make = row.createEl("button", { cls: "mod-cta", text: "Create", attr: { type: "button" } });
		const go = () => {
			const name = input.value.trim();
			if (!name) {
				input.focus();
				input.placeholder = "Type a name first";
				return;
			}
			this.close();
			void this.plugin.newTopicNote(name);
		};
		make.addEventListener("click", go);
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && !e.isComposing) {
				e.preventDefault();
				go();
			}
		});
		window.setTimeout(() => input.focus(), 0);
	}

	onClose() {
		this.contentEl.empty();
	}
}
