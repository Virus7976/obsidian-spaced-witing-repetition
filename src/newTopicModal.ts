// "New topic note": asks for a name and says which template it uses, then makes the note.
// Nothing is made until you click Create (or press Enter).
import { ButtonComponent, Modal, SearchComponent, Setting, type TextComponent } from "obsidian";
import { drawEmojiPicker } from "./emojiModal";
import type SpacedWritingPlugin from "./main";
import { focusBack } from "./focusBack";

export class NewTopicModal extends Modal {
	constructor(private plugin: SpacedWritingPlugin) {
		super(plugin.app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle("New topic note");
		this.modalEl.addClass("sw-new-topic-modal");
		const template = this.plugin.newNoteTemplate();
		const tag = "#" + this.plugin.tagName();
		let input!: TextComponent;
		new Setting(contentEl)
			.setName("Name")
			.setDesc(template ? `It uses your template "${template.basename}", and gets ${tag}.` : `No template is set, so it is an empty note with ${tag}. Pick a template in Settings, Topics, New topic notes.`)
			.addText((t) => {
				input = t;
				t.setPlaceholder("The heart");
				t.inputEl.setAttr("aria-label", "Name of the new note");
			});
		new Setting(contentEl).setName("Emoji").setDesc("You can skip it. It shows in the list in place of the initials.");
		let emoji = "";
		const look = new SearchComponent(contentEl).setPlaceholder("Look for an emoji, like math");
		look.inputEl.addClass("sw-emoji-search");
		look.inputEl.setAttr("aria-label", "Look for an emoji");
		const picker = drawEmojiPicker(contentEl, this.plugin, "", (e) => (emoji = e));
		picker.search("");
		input.onChange((v) => {
			if (!look.getValue().trim()) picker.search(v);
		});
		look.onChange((v) => picker.search(v.trim() || input.getValue()));
		const go = () => {
			const name = input.getValue().trim();
			if (!name) {
				input.inputEl.focus();
				input.setPlaceholder("Type a name first");
				return;
			}
			this.close();
			void this.plugin.newTopicNote(name, emoji);
		};
		const row = contentEl.createDiv({ cls: "modal-button-container" });
		const other = new ButtonComponent(row).setButtonText("Use a note I have…").onClick(() => {
			this.close();
			this.plugin.openAdd();
		});
		other.buttonEl.addClass("mod-muted", "sw-modal-left");
		new ButtonComponent(row).setButtonText("Create").setCta().onClick(go);
		new ButtonComponent(row).setButtonText("Cancel").onClick(() => this.close());
		// Enter in the name box makes the note. Elsewhere (an emoji, a button) it does what it does there.
		input.inputEl.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" || e.isComposing) return;
			e.preventDefault();
			go();
		});
		window.setTimeout(() => input.inputEl.focus(), 0);
	}

	onClose() {
		this.contentEl.empty();
		focusBack(this.app);
	}
}
