// Before any word note is written: which words, what happens to each, and with which AI. You pick, then start.
import { ButtonComponent, Modal, Setting, type ToggleComponent } from "obsidian";
import { plural } from "./text";
import type SpacedWritingPlugin from "./main";
import { focusBack } from "./focusBack";
import type { ObsiItem } from "./obsi";

export interface WordNotePlan {
	o: ObsiItem;
	path: string;
	/** new: no note yet. again: a note this plugin made with the main AI; the heavy AI makes it again. */
	what: "new" | "again";
	by?: string;
}

export class WordNotesModal extends Modal {
	private stop = false;
	private running = false;

	constructor(
		private plugin: SpacedWritingPlugin,
		private plan: WordNotePlan[],
		private kept: number,
	) {
		super(plugin.app);
	}

	onOpen() {
		this.setTitle("Make word notes");
		this.modalEl.addClass("sw-wordnotes-modal");
		const { contentEl } = this;
		const h = this.plugin.ai.heavy();
		const s = this.plugin.settings;
		const how = contentEl.createDiv({ cls: "sw-wordnotes-how" });
		if (h) how.createEl("p", { text: `${h.t.model} writes one note for each word you pick, in "${s.wordFolder}". Each word is one AI call.` });
		else
			new Setting(how)
				.setName("Set up AI first")
				.setDesc("Word notes are written by AI.")
				.addButton((b) =>
					b
						.setButtonText("Set up AI")
						.setCta()
						.onClick(() => {
							this.close();
							this.plugin.openAiSetup();
						}),
				);
		how.createEl("p", {
			cls: "sw-muted",
			text: `Nothing outside "${s.wordFolder}" changes, and no note you wrote or changed.${this.kept ? ` ${this.kept} ${this.kept === 1 ? "note is" : "notes are"} yours or changed by you, and ${this.kept === 1 ? "is" : "are"} left as ${this.kept === 1 ? "it is" : "they are"}.` : ""}`,
		});
		if (!this.plan.length) {
			contentEl.createEl("p", { text: "Every saved word has its note. Nothing to do." });
			return;
		}
		const picked = new Set(this.plan.map((p) => p.path));
		const toggles: ToggleComponent[] = [];
		let all!: ButtonComponent;
		const bar = new Setting(contentEl).setName(plural(this.plan.length, "word")).addButton((b) => {
			all = b.onClick(() => {
				const on = !picked.size;
				toggles.forEach((t) => t.setValue(on));
			});
		});
		bar.settingEl.addClass("sw-wordnotes-bar");
		const list = contentEl.createDiv({ cls: "sw-wordnotes-list", attr: { "data-sidebar-jump-scroll": "" } });
		for (const p of this.plan) {
			new Setting(list)
				.setName(p.o.word)
				.setDesc(p.what === "new" ? "New note" : `Make again (made by ${p.by})`)
				.addToggle((t) => {
					toggles.push(t);
					t.setValue(true).onChange((on) => {
						if (on) picked.add(p.path);
						else picked.delete(p.path);
						update();
					});
				});
		}
		const foot = contentEl.createDiv({ cls: "modal-button-container" });
		const status = foot.createSpan({ cls: "sw-wordnotes-status" });
		const go = new ButtonComponent(foot).setCta();
		const update = () => {
			go.setButtonText(`Make ${plural(picked.size, "note")}`);
			go.setDisabled(!picked.size || !h);
			all.setButtonText(picked.size ? "Pick none" : "Pick all");
		};
		update();
		let finished = false;
		go.onClick(() => {
			if (finished) return this.close();
			if (this.running) {
				this.stop = true;
				go.setDisabled(true);
				go.setButtonText("Stopping…");
				return;
			}
			this.running = true;
			for (const t of toggles) t.setDisabled(true);
			all.setDisabled(true);
			go.setButtonText("Stop");
			go.removeCta();
			const todo = this.plan.filter((p) => picked.has(p.path)).map((p) => p.o);
			void this.plugin
				.makeWordNotes(todo, (done, made) => status.setText(`${done} of ${todo.length} done, ${made} made…`), () => this.stop)
				.then((made) => {
					this.running = false;
					finished = true;
					status.setText(made ? `Made ${plural(made, "note")} in ${s.wordFolder}.` : `No note was made. ${this.plugin.ai.lastError}`);
					go.setButtonText("Done");
					go.setDisabled(false);
					go.setCta();
				});
		});
	}

	onClose() {
		this.stop = true;
		this.contentEl.empty();
		focusBack(this.app);
	}
}
