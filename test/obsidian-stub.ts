// A small stand-in for the obsidian module, so tests run in node. The vault reads and writes a real
// folder: tests point it at a scratch copy, never at a real vault.
import * as fs from "node:fs";
import * as path from "node:path";

export class TAbstractFile { constructor(public path: string) {} }
export class TFile extends TAbstractFile {
	get basename() { return path.posix.basename(this.path).replace(/\.md$/, ""); }
	get extension() { return path.posix.extname(this.path).slice(1); }
}
export class TFolder extends TAbstractFile {}
/** Only for imports: tests draw no buttons. */
export class ButtonComponent {}
/** Only for imports: tests press no keys. */
export class Scope {}

export function normalizePath(p: string) {
	return p.split("\\").join("/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
}

export function moment(d = new Date(2026, 11, 6, 14, 5)) {
	const pad = (n: number) => String(n).padStart(2, "0");
	return {
		format: (f: string) =>
			f.replace(/YYYY/g, String(d.getFullYear())).replace(/MM/g, pad(d.getMonth() + 1)).replace(/DD/g, pad(d.getDate())).replace(/HH/g, pad(d.getHours())).replace(/mm/g, pad(d.getMinutes())),
	};
}

export function getAllTags(cache: { tags?: { tag: string }[] }) {
	return (cache.tags ?? []).map((t) => t.tag);
}

export function requestUrl() {
	throw new Error("no network in tests");
}

export class FakeVault {
	constructor(public root: string) {}
	private abs(p: string) { return path.join(this.root, p); }
	getAbstractFileByPath(p: string) {
		const a = this.abs(p);
		if (!fs.existsSync(a)) return null;
		return fs.statSync(a).isDirectory() ? new TFolder(p) : new TFile(p);
	}
	async createFolder(p: string) { fs.mkdirSync(this.abs(p)); }
	async create(p: string, text: string) {
		if (fs.existsSync(this.abs(p))) throw new Error("exists");
		fs.writeFileSync(this.abs(p), text);
		return new TFile(p);
	}
	async process(f: TFile, fn: (d: string) => string) {
		const t = fn(fs.readFileSync(this.abs(f.path), "utf8"));
		fs.writeFileSync(this.abs(f.path), t);
		return t;
	}
}

export function fakeApp(root: string) {
	return {
		vault: new FakeVault(root),
		fileManager: { generateMarkdownLink: (f: TFile) => `[[${f.basename}]]` },
	};
}

export class MarkdownView {}
export class ItemView {}
export class Notice {}
export const MarkdownRenderer = {};
