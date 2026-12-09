// One window to set up AI. It looks for models on this device first, then offers a service with a
// key. A choice is saved only after a test call answers, so a broken setup is never kept.
import { FuzzySuggestModal, Modal, Platform, setIcon, type App, type FuzzyMatch } from "obsidian";
import type SpacedWritingPlugin from "./main";
import type { AiTarget } from "./ai";
import { findLocalModels, findNetworkModels, sizeLabel, type FoundModel } from "./local";
import { PROVIDERS, SERVICES, type AiProvider } from "./settings";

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
		this.setTitle(this.which === "deep" ? "Set up the heavy AI" : "Set up AI");
		const { contentEl } = this;
		contentEl.createEl("p", {
			cls: "sw-ai-intro",
			text:
				this.which === "deep"
					? "A stronger model for the big jobs: it writes a full note for each of your words. Your main AI still does the quick checks. DeepSeek works well and costs little."
					: "AI reads your answer and a short part of the note. It suggests a grade and says what you missed. It never writes for you.",
		});

		if (!Platform.isMobileApp) {
			contentEl.createDiv({ cls: "sw-ai-head", text: "On this computer" });
			contentEl.createDiv({ cls: "sw-ai-sub", text: "Private. Nothing leaves this device." });
			this.localEl = contentEl.createDiv({ cls: "sw-ai-list" });
		}

		contentEl.createDiv({ cls: "sw-ai-head", text: "On your network" });
		contentEl.createDiv({ cls: "sw-ai-sub", text: "A computer in your home that runs Ollama or LM Studio. Nothing leaves your home." });
		this.drawNetwork(contentEl.createDiv({ cls: "sw-ai-service" }));

		contentEl.createDiv({ cls: "sw-ai-head", text: "A service with a key" });
		contentEl.createDiv({ cls: "sw-ai-sub", text: "Anthropic, OpenAI, OpenRouter, Gemini and more. The key stays in the key store on this device." });
		this.drawService(contentEl.createDiv({ cls: "sw-ai-service" }));

		this.resultEl = contentEl.createDiv({ cls: "sw-ai-result" });
		if (this.localEl) void this.look();
	}

	onClose() {
		this.contentEl.empty();
	}

	private async look() {
		const el = this.localEl;
		el.empty();
		el.createDiv({ cls: "sw-ai-looking", text: "Looking for models…" });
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
		if (!this.showAll && this.found.length > SHOW) {
			const more = el.createEl("button", { cls: "sw-link-btn", text: `Show all ${this.found.length} models`, attr: { type: "button" } });
			more.addEventListener("click", () => {
				this.showAll = true;
				this.drawLocal();
			});
		}
		if (!this.found.length) el.createDiv({ cls: "sw-ai-empty", text: "No model app found. Ollama and LM Studio are free: install one, get a small model, then look again." });
		const again = el.createEl("button", { cls: "sw-link-btn", attr: { type: "button" } });
		setIcon(again.createSpan(), "refresh-cw");
		again.createSpan({ text: "Look again" });
		again.addEventListener("click", () => void this.look());
	}

	private row(parent: HTMLElement, title: string, desc: string, current: boolean, onClick: () => void) {
		const row = parent.createDiv({ cls: "sw-ai-row" });
		row.toggleClass("is-current", current);
		const text = row.createDiv({ cls: "sw-ai-row-text" });
		text.createDiv({ cls: "sw-ai-row-title", text: title });
		text.createDiv({ cls: "sw-ai-row-desc", text: desc });
		const b = row.createEl("button", { text: current ? "In use" : "Use", attr: { type: "button" } });
		if (current) b.disabled = true;
		else b.addEventListener("click", onClick);
	}

	private drawNetwork(el: HTMLElement) {
		const s = this.cfg;
		const f = el.createEl("label", { cls: "sw-ai-field" });
		f.createSpan({ cls: "sw-ai-label", text: "Computer" });
		const host = f.createEl("input", { type: "text", attr: { placeholder: "192.168.1.20", inputmode: "url", spellcheck: "false", autocomplete: "off" } });
		host.value = s.provider === "network" ? safeHost(s.baseUrl) : ((this.app.loadLocalStorage(NET_KEY) as string | null) ?? "");
		const look = f.createEl("button", { text: "Look", attr: { type: "button" } });
		const listEl = el.createDiv({ cls: "sw-ai-list" });
		const go = async () => {
			listEl.empty();
			listEl.createDiv({ cls: "sw-ai-looking", text: "Looking for models…" });
			const found = await findNetworkModels(host.value);
			listEl.empty();
			if (found === null) {
				listEl.createDiv({ cls: "sw-ai-empty", text: "Type the address of a computer in your home, like 192.168.1.20." });
				return;
			}
			this.app.saveLocalStorage(NET_KEY, host.value.trim());
			if (!found.length) {
				listEl.createDiv({ cls: "sw-ai-empty", text: "No models found there. In Ollama, turn on Expose Ollama to the network. In LM Studio, turn on Serve on Local Network." });
				return;
			}
			for (const m of found.slice(0, 12)) {
				const current = s.on && s.provider === "network" && s.baseUrl === m.baseUrl && s.model === m.model;
				const size = sizeLabel(m.bytes);
				this.row(listEl, m.model, m.app + (size ? " · " + size : ""), current, () => void this.choose({ provider: "network", app: m.app, baseUrl: m.baseUrl, model: m.model }, ""));
			}
		};
		look.addEventListener("click", () => void go());
		host.addEventListener("keydown", (e) => {
			if (e.key === "Enter") void go();
		});
	}

	private drawService(el: HTMLElement) {
		const s = this.cfg;
		let provider: AiProvider = SERVICES.includes(s.provider) ? s.provider : this.which === "deep" ? "deepseek" : "anthropic";

		const field = (label: string) => {
			const f = el.createEl("label", { cls: "sw-ai-field" });
			f.createSpan({ cls: "sw-ai-label", text: label });
			return f;
		};
		const pick = field("Service").createEl("select", { cls: "dropdown" });
		for (const p of SERVICES) pick.createEl("option", { value: p, text: PROVIDERS[p].name });
		pick.value = provider;

		const urlField = field("Address");
		const url = urlField.createEl("input", { type: "text", attr: { placeholder: "https://…/v1", inputmode: "url", spellcheck: "false", autocomplete: "off" } });
		const key = field("Key").createEl("input", { type: "password", attr: { autocomplete: "off", spellcheck: "false" } });
		const modelField = field("Model");
		const model = modelField.createEl("input", { type: "text", attr: { spellcheck: "false", autocomplete: "off" } });
		const choose = modelField.createEl("button", { text: "Pick", attr: { type: "button", "aria-label": "Pick from this service's models" } });
		const getKey = el.createEl("a", { cls: "sw-ai-keylink", text: "Get a key" });
		const hasKey = !!this.savedKey();
		const keyNow = () => key.value.trim() || (provider === s.provider && hasKey ? this.savedKey() : "");

		const fill = () => {
			const p = PROVIDERS[provider];
			const same = provider === s.provider;
			url.value = same && s.baseUrl ? s.baseUrl : p.url;
			model.value = same && s.model ? s.model : p.model;
			model.placeholder = p.model || "model name";
			urlField.toggleClass("sw-hidden", provider !== "custom");
			getKey.toggleClass("sw-hidden", !p.keyPage);
			if (p.keyPage) getKey.href = p.keyPage;
			key.value = "";
			key.placeholder = same && hasKey ? "Saved. Type to replace it." : "Paste your key";
		};
		fill();
		choose.addEventListener("click", () => {
			const k = keyNow();
			if (!k) return this.fail("Paste the key first.");
			const t: AiTarget = { provider, app: PROVIDERS[provider].name, baseUrl: url.value.trim().replace(/\/+$/, ""), model: "" };
			choose.disabled = true;
			void this.plugin.ai.listModels(t, k).then((list) => {
				choose.disabled = false;
				if (!list) return this.fail(this.plugin.ai.lastError || "Could not get the models.");
				if (!list.length) return this.fail("This service lists no models. Type the model name.");
				new ModelPicker(this.app, list, (id) => (model.value = id)).open();
			});
		});
		pick.addEventListener("change", () => {
			provider = pick.value as AiProvider;
			fill();
		});

		const use = el.createEl("button", { cls: "mod-cta", text: "Use this service", attr: { type: "button" } });
		use.addEventListener("click", () => {
			const k = keyNow();
			if (!k) return this.fail("Paste the key first.");
			const hint = PROVIDERS[provider].keyHint;
			if (hint && key.value.trim() && !hint.test(k)) return this.fail(`That does not look like a key from ${PROVIDERS[provider].name}. Check the service.`);
			if (!model.value.trim()) return this.fail("Type a model name.");
			void this.choose({ provider, app: PROVIDERS[provider].name, baseUrl: url.value.trim().replace(/\/+$/, ""), model: model.value.trim() }, k);
		});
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
		const b = el.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } });
		b.addEventListener("click", () => this.close());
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
	}

	getItems() {
		return this.items;
	}

	getItemText(i: { id: string }) {
		return i.id;
	}

	renderSuggestion(m: FuzzyMatch<{ id: string; hint: string }>, el: HTMLElement) {
		el.addClass("sw-pick-row");
		el.createSpan({ text: m.item.id });
		if (m.item.hint) el.createSpan({ cls: "sw-pick-hint", text: m.item.hint });
	}

	onChooseItem(i: { id: string }) {
		this.onPick(i.id);
	}
}
