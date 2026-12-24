// One window to set up AI. It looks for models on this device first, then offers a service with a
// key. A choice is saved only after a test call answers, so a broken setup is never kept.
import { ButtonComponent, FuzzySuggestModal, Modal, Platform, Setting, type App, type FuzzyMatch } from "obsidian";
import type SpacedWritingPlugin from "./main";
import type { AiTarget } from "./ai";
import { findLocalModels, findNetworkModels, sizeLabel, type FoundModel } from "./local";
import { PROVIDERS, SERVICES, type AiProvider } from "./settings";
import { pickerKeys } from "./pickerKeys";

const SHOW = 6;
/** The last computer address typed, so it is there next time. Not a secret: a home address only. */
const NET_KEY = "spaced-writing-network-host";

export class AiSetupModal extends Modal {
	private localEl!: HTMLElement;
	private resultEl!: HTMLElement;
	private showAll = false;
	private found: FoundModel[] = [];
	private busy = false;

	constructor(
		private plugin: SpacedWritingPlugin,
		private which: "ai" | "deep" = "ai",
	) {
		super(plugin.app);
	}

	/** The settings this window sets: the main AI, or the heavy one. */
	private get cfg() {
		return this.which === "deep" ? this.plugin.settings.deep : this.plugin.settings.ai;
	}

	private savedKey(): string {
		return this.plugin.ai.savedKey(this.cfg.keyName);
	}

	onOpen() {
		this.modalEl.addClass("sw-ai-modal");
		this.setTitle(this.which === "deep" ? "Heavy AI" : "Set up AI");
		const { contentEl } = this;
		contentEl.createDiv({
			cls: "setting-item-description sw-ai-intro",
			text: this.which === "deep" ? "Writes your word notes. Your main AI still does the quick checks." : "Suggests a grade and says what you missed. It never writes for you.",
		});
		// The heavy AI is most often a service (DeepSeek): that comes first there.
		const service = () => {
			new Setting(contentEl).setName("A service with a key").setDesc("The key stays in the key store on this device.").setHeading();
			this.drawService(contentEl);
		};
		if (this.which === "deep") service();
		if (!Platform.isMobileApp) {
			const head = new Setting(contentEl).setName("On this computer").setDesc("Private. Nothing leaves this device.").setHeading();
			head.addExtraButton((b) => b.setIcon("refresh-cw").setTooltip("Look again").onClick(() => void this.look()));
			this.localEl = contentEl.createDiv({ cls: "sw-ai-list" });
		}
		new Setting(contentEl).setName("On your network").setDesc("A computer in your home with Ollama or LM Studio.").setHeading();
		this.drawNetwork(contentEl);
		if (this.which !== "deep") service();
		this.resultEl = contentEl.createDiv({ cls: "sw-ai-result" });
		if (this.localEl) void this.look();
	}

	onClose() {
		this.contentEl.empty();
	}

	private async look() {
		const el = this.localEl;
		el.empty();
		el.createDiv({ cls: "setting-item-description sw-ai-looking", text: "Looking for models…" });
		this.found = await findLocalModels();
		this.drawLocal();
	}

	private drawLocal() {
		const el = this.localEl;
		el.empty();
		const s = this.cfg;
		const list = this.showAll ? this.found : this.found.slice(0, SHOW);
		for (const m of list) {
			const current = s.on && s.provider === "local" && s.baseUrl === m.baseUrl && s.model === m.model;
			const size = sizeLabel(m.bytes);
			this.row(el, m.model, m.app + (size ? " · " + size : ""), current, () => void this.choose({ provider: "local", app: m.app, baseUrl: m.baseUrl, model: m.model }, ""));
		}
		if (!this.showAll && this.found.length > SHOW)
			new Setting(el).setDesc(`${this.found.length - SHOW} more`).addButton((b) =>
				b.setButtonText("Show all").onClick(() => {
					this.showAll = true;
					this.drawLocal();
				}),
			);
		if (!this.found.length) el.createDiv({ cls: "setting-item-description sw-ai-empty", text: "No model app found. Ollama and LM Studio are free." });
	}

	private row(parent: HTMLElement, title: string, desc: string, current: boolean, onClick: () => void) {
		new Setting(parent)
			.setName(title)
			.setDesc(desc)
			.addButton((b) => {
				b.setButtonText(current ? "In use" : "Use");
				if (current) b.setDisabled(true);
				else b.onClick(onClick);
			});
	}

	private drawNetwork(parent: HTMLElement) {
		const s = this.cfg;
		const listEl = createDiv({ cls: "sw-ai-list" });
		let host = s.provider === "network" ? safeHost(s.baseUrl) : ((this.app.loadLocalStorage(NET_KEY) as string | null) ?? "");
		const go = async () => {
			listEl.empty();
			listEl.createDiv({ cls: "setting-item-description sw-ai-looking", text: "Looking for models…" });
			const found = await findNetworkModels(host);
			listEl.empty();
			if (found === null) {
				listEl.createDiv({ cls: "setting-item-description sw-ai-empty", text: "Type an address like 192.168.1.20." });
				return;
			}
			this.app.saveLocalStorage(NET_KEY, host.trim());
			if (!found.length) {
				listEl.createDiv({ cls: "setting-item-description sw-ai-empty", text: "No models there. Turn on network access in Ollama or LM Studio." });
				return;
			}
			for (const m of found.slice(0, 12)) {
				const current = s.on && s.provider === "network" && s.baseUrl === m.baseUrl && s.model === m.model;
				const size = sizeLabel(m.bytes);
				this.row(listEl, m.model, m.app + (size ? " · " + size : ""), current, () => void this.choose({ provider: "network", app: m.app, baseUrl: m.baseUrl, model: m.model }, ""));
			}
		};
		new Setting(parent)
			.setName("Computer")
			.addText((t) => {
				t.setPlaceholder("192.168.1.20")
					.setValue(host)
					.onChange((v) => (host = v));
				t.inputEl.setAttrs({ inputmode: "url", spellcheck: "false", autocomplete: "off" });
				t.inputEl.addEventListener("keydown", (e) => {
					if (e.key === "Enter") void go();
				});
			})
			.addButton((b) => b.setButtonText("Look").onClick(() => void go()));
		parent.appendChild(listEl);
	}

	private drawService(parent: HTMLElement) {
		const s = this.cfg;
		let provider: AiProvider = SERVICES.includes(s.provider) ? s.provider : this.which === "deep" ? "deepseek" : "anthropic";
		const hasKey = !!this.savedKey();
		let keyText = "";
		const keyNow = () => keyText.trim() || (provider === s.provider && hasKey ? this.savedKey() : "");

		let url!: HTMLInputElement;
		let key!: HTMLInputElement;
		let model!: HTMLInputElement;
		let keyLink!: HTMLAnchorElement;
		new Setting(parent).setName("Service").addDropdown((d) => {
			for (const p of SERVICES) d.addOption(p, PROVIDERS[p].name);
			d.setValue(provider).onChange((v) => {
				provider = v as AiProvider;
				fill();
			});
		});
		const urlRow = new Setting(parent).setName("Address").addText((t) => {
			url = t.inputEl;
			t.setPlaceholder("https://…/v1");
			url.setAttrs({ inputmode: "url", spellcheck: "false", autocomplete: "off" });
		});
		const keyRow = new Setting(parent).setName("Key").addText((t) => {
			key = t.inputEl;
			key.type = "password";
			key.setAttrs({ spellcheck: "false", autocomplete: "off" });
			t.onChange((v) => (keyText = v));
		});
		keyLink = keyRow.descEl.createEl("a", { text: "Get a key" });
		new Setting(parent)
			.setName("Model")
			.addText((t) => {
				model = t.inputEl;
				model.setAttrs({ spellcheck: "false", autocomplete: "off" });
			})
			.addButton((b) =>
				b.setButtonText("Pick").onClick(() => {
					const k = keyNow();
					if (!k) return this.fail("Paste the key first.");
					const t: AiTarget = { provider, app: PROVIDERS[provider].name, baseUrl: url.value.trim().replace(/\/+$/, ""), model: "" };
					b.setDisabled(true);
					void this.plugin.ai.listModels(t, k).then((list) => {
						b.setDisabled(false);
						if (!list) return this.fail(this.plugin.ai.lastError || "Could not get the models.");
						if (!list.length) return this.fail("This service lists no models. Type the model name.");
						new ModelPicker(this.app, list, (id) => (model.value = id)).open();
					});
				}),
			);
		new Setting(parent).addButton((b) =>
			b
				.setButtonText("Use this service")
				.setCta()
				.onClick(() => {
					const k = keyNow();
					if (!k) return this.fail("Paste the key first.");
					const hint = PROVIDERS[provider].keyHint;
					if (hint && keyText.trim() && !hint.test(k)) return this.fail(`That does not look like a key from ${PROVIDERS[provider].name}. Check the service.`);
					if (!model.value.trim()) return this.fail("Type a model name.");
					void this.choose({ provider, app: PROVIDERS[provider].name, baseUrl: url.value.trim().replace(/\/+$/, ""), model: model.value.trim() }, k);
				}),
		);

		const fill = () => {
			const p = PROVIDERS[provider];
			const same = provider === s.provider;
			url.value = same && s.baseUrl ? s.baseUrl : p.url;
			model.value = same && s.model ? s.model : p.model;
			model.placeholder = p.model || "model name";
			urlRow.settingEl.toggleClass("sw-hidden", provider !== "custom");
			keyLink.toggleClass("sw-hidden", !p.keyPage);
			if (p.keyPage) keyLink.href = p.keyPage;
			key.value = "";
			keyText = "";
			key.placeholder = same && hasKey ? "Saved. Type to replace it." : "Paste your key";
		};
		fill();
	}

	/** Tests a choice, and saves it only when it answers. */
	private async choose(t: AiTarget, key: string) {
		if (this.busy) return;
		this.busy = true;
		this.resultEl.empty();
		this.resultEl.removeClass("is-bad", "is-good");
		this.resultEl.setText(`Checking ${t.model}…`);
		const problem = await this.plugin.ai.check(t, key);
		this.busy = false;
		if (problem) return this.fail(problem);
		if (PROVIDERS[t.provider].key) this.app.secretStorage.setSecret(this.cfg.keyName, key);
		this.plugin.useAi(t, this.which);
		const where = t.provider === "local" ? " Nothing leaves this device." : t.provider === "network" ? " Nothing leaves your home." : "";
		this.done(`It works. ${this.which === "deep" ? "Word notes use" : "The check uses"} ${t.model}${t.provider === "local" || t.provider === "network" ? " in " : " on "}${t.app}.${where}`);
		if (this.localEl) this.drawLocal();
	}

	private fail(text: string) {
		this.resultEl.empty();
		this.resultEl.removeClass("is-good");
		this.resultEl.addClass("is-bad");
		this.resultEl.setText(text);
	}

	private done(text: string) {
		const el = this.resultEl;
		el.empty();
		el.removeClass("is-bad");
		el.addClass("is-good");
		el.createSpan({ text });
		const b = new ButtonComponent(el).setButtonText("Done").setCta().onClick(() => this.close());
		b.buttonEl.focus();
	}
}

function safeHost(url: string): string {
	try {
		return new URL(url).hostname;
	} catch {
		return "";
	}
}

class ModelPicker extends FuzzySuggestModal<{ id: string; hint: string }> {
	constructor(
		app: App,
		private items: { id: string; hint: string }[],
		private onPick: (id: string) => void,
	) {
		super(app);
		this.setPlaceholder("Small and fast models come first");
		this.emptyStateText = "No model matches. Try fewer letters, or type its name in the box.";
		this.setInstructions(pickerKeys("use this model"));
	}

	getItems() {
		return this.items;
	}

	getItemText(i: { id: string }) {
		return i.id;
	}

	renderSuggestion(m: FuzzyMatch<{ id: string; hint: string }>, el: HTMLElement) {
		// Obsidian's own two-line row, with the typed letters marked.
		el.addClass("mod-complex");
		const content = el.createDiv({ cls: "suggestion-content" });
		super.renderSuggestion(m, content.createDiv({ cls: "suggestion-title" }));
		if (m.item.hint) content.createDiv({ cls: "suggestion-note", text: m.item.hint });
	}

	onChooseItem(i: { id: string }) {
		this.onPick(i.id);
	}
}
