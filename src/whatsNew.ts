// What's new: the CHANGELOG, in a tab. It opens once after an update (it can be turned off).
import { ButtonComponent, ItemView, MarkdownRenderer, Notice, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { focusLost } from "./focusBack";
import CHANGELOG from "../CHANGELOG.md";
import type SpacedWritingPlugin from "./main";

export const WHATS_NEW_VIEW = "spaced-writing-whats-new";

export function compareVersions(a: string, b: string): number {
	const x = a.split(".").map(Number);
	const y = b.split(".").map(Number);
	for (let i = 0; i < Math.max(x.length, y.length); i++) {
		const d = (x[i] ?? 0) - (y[i] ?? 0);
		if (d) return Math.sign(d);
	}
	return 0;
}

function releases(): { version: string; body: string }[] {
	return CHANGELOG.split(/^## /m)
		.slice(1)
		.map((part) => ({ version: /^[0-9.]+/.exec(part)?.[0] ?? "", body: "## " + part.trim() }))
		.filter((r) => r.version);
}

export class WhatsNewView extends ItemView {
	private since = "";

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: SpacedWritingPlugin,
	) {
		super(leaf);
	}

	getViewType() {
		return WHATS_NEW_VIEW;
	}
	getDisplayText() {
		return "What's new in Spaced Writing";
	}
	getIcon() {
		return "gift";
	}

	async setState(state: unknown, result: ViewStateResult) {
		const since = (state as { since?: unknown } | null)?.since;
		this.since = typeof since === "string" ? since : "";
		await super.setState(state, result);
		await this.draw();
	}

	getState(): Record<string, unknown> {
		return { since: this.since };
	}

	async onOpen() {
		await this.draw();
	}

	private async draw() {
		const root = this.contentEl;
		root.empty();
		root.addClass("sw-whats-new");
		const page = root.createDiv({ cls: "sw-wn-page" });
		page.createEl("h1", { text: "What's new" });
		const list = releases();
		const latest = list[0]?.version ?? "";
		const fresh = list.filter((r) => this.since && compareVersions(r.version, this.since) > 0);
		page.createEl("p", { cls: "sw-wn-lead", text: fresh.length ? `Spaced Writing is now ${latest}. Here is what changed since ${this.since}.` : `Spaced Writing ${latest}.` });
		for (const r of list) {
			const isNew = fresh.includes(r);
			const box = page.createDiv({ cls: isNew ? "sw-wn-release is-new" : "sw-wn-release" });
			await MarkdownRenderer.render(this.app, r.body, box, "", this);
			const h2 = box.querySelector("h2");
			if (isNew) h2?.createSpan({ cls: "sw-wn-badge", text: "New" });
			// For Sidebar Jump: each version is a group, its heading a stop, so { and } go from one to the next.
			box.setAttr("data-sidebar-jump-group-box", "");
			h2?.setAttrs({ "data-sidebar-jump-group": "", "data-sidebar-jump-row": "", "data-sidebar-jump-label": r.version });
		}
		if (this.plugin.settings.showWhatsNew) {
			const foot = page.createDiv({ cls: "sw-wn-foot" });
			new ButtonComponent(foot).setButtonText("Do not open this after updates").onClick(() => {
				this.plugin.settings.showWhatsNew = false;
				this.plugin.saveSoon();
				// The button goes away: the keyboard stays on the page, not on nothing.
				foot.remove();
				root.tabIndex = -1;
				const keep = () => focusLost() && root.isConnected && root.focus({ preventScroll: true });
				keep();
				// Sidebar Jump may still be finishing the Enter that pressed it: look again a moment later.
				window.setTimeout(keep, 60);
				new Notice("Turn it on again in Settings, Spaced Writing.");
			});
		}
	}
}
