import {ItemView, setIcon, setTooltip} from "obsidian";
import {patchHunks} from "./native-git.js";
import {t} from "./review.js";

export const changesViewType = "vault-branch-sync-changes";

function action(parent, title, callback, icon) {
    const button = parent.createEl("button", {text: icon ? "" : title, attr: {type: "button", "aria-label": title}});
    if (icon) { button.addClass("clickable-icon"); setIcon(button, icon); setTooltip(button, title); }
    button.addEventListener("click", callback);
    return button;
}

export class ChangesView extends ItemView {
    constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.request = 0; }
    getViewType() { return changesViewType; }
    getDisplayText() { return t("Vault changes", "笔记更改"); }
    getIcon() { return "git-pull-request"; }

    async onOpen() {
        this.contentEl.addClass("vbs-changes");
        const bar = this.contentEl.createDiv({cls: "vbs-actions"});
        action(bar, t("Pull", "拉取"), () => this.plugin.run(false));
        action(bar, "Sync", () => this.plugin.run(true)).addClass("mod-cta");
        action(bar, t("Commit staged locally", "仅提交暂存"), () => this.plugin.perform("commit"));
        action(bar, t("Push local commits", "推送本地提交"), () => this.plugin.perform("push"));
        action(bar, t("Refresh", "刷新"), () => this.refresh(), "refresh-cw");
        this.branch = this.contentEl.createDiv({cls: "vbs-branch"});
        this.list = this.contentEl.createDiv();
        this.detail = this.contentEl.createDiv({cls: "vbs-detail"});
        const win = this.contentEl.ownerDocument.defaultView;
        const schedule = () => {
            win.clearTimeout(this.timer);
            this.timer = win.setTimeout(() => this.refresh(), 220);
        };
        for (const event of ["modify", "create", "delete", "rename"]) this.registerEvent(this.app.vault.on(event, schedule));
        this.registerDomEvent(win, "focus", schedule);
        this.register(() => win.clearTimeout(this.timer));
        await this.refresh();
    }

    async onClose() { this.request++; this.list = null; }
    select(path, group) { this.selection = {path, group}; return this.refresh(); }

    async refresh() {
        if (!this.list) return;
        const request = ++this.request;
        const plugin = this.plugin;
        if (!plugin.usesDesktopGit()) {
            this.branch.setText(t("Enable the desktop checkout in settings to review the Git index.", "请在设置中启用本地 Git 工作区。"));
            this.list.empty(); this.detail.empty(); return;
        }
        try {
            const repo = await plugin.desktop();
            const status = await repo.status();
            if (request !== this.request) return;
            this.branch.setText(status.branch);
            const groups = [
                ["conflicted", t("Conflicts", "冲突")], ["staged", t("Staged", "已暂存")], ["unstaged", t("Changes", "未暂存")]
            ];
            this.list.empty(); this.detail.empty();
            let selected;
            for (const [group, title] of groups) {
                const entries = status[group];
                if (!entries.length) continue;
                this.list.createEl("h4", {text: title + " · " + entries.length});
                for (const entry of entries) {
                    const row = this.list.createDiv({cls: "vbs-file"});
                    const path = action(row, entry.path, () => this.select(entry.path, group));
                    path.addClass("vbs-path"); path.title = entry.path;
                    row.createEl("small", {text: entry.code});
                    const staged = group === "staged";
                    const label = staged ? t("Unstage file", "取消暂存") : group === "conflicted" ? t("Mark resolved", "标记已解决") : t("Stage file", "暂存文件");
                    action(row, label + " · " + entry.path, () => plugin.perform(staged ? "unstage" : "stage", entry.path), staged ? "minus" : "plus");
                    if (this.selection?.path === entry.path && this.selection.group === group) {
                        selected = entry; row.addClass("is-selected");
                    }
                }
            }
            if (!status.staged.length && !status.unstaged.length && !status.conflicted.length) {
                this.list.createEl("p", {text: t("Working tree clean.", "工作区干净。")});
            }
            if (!selected) return;
            const {group} = this.selection;
            const patch = await repo.diff(selected.path, group, selected.code);
            if (request !== this.request) return;
            this.detail.createEl("h4", {text: selected.path});
            if (group === "conflicted") {
                const file = this.app.vault.getFileByPath(selected.path);
                if (file) action(this.detail, t("Open to resolve conflict", "打开文件处理冲突"), () => this.app.workspace.getLeaf("tab").openFile(file));
            }
            const hunks = group === "conflicted" || selected.code === "?" ? [] : patchHunks(patch);
            let remainingLines = 1600;
            const display = text => {
                const lines = text.trimEnd().split("\n");
                const pre = this.detail.createEl("pre", {cls: "vbs-diff"});
                for (const line of lines.slice(0, remainingLines)) {
                    const cls = line.startsWith("@@") ? "vbs-range" : line.startsWith("+") ? "vbs-add" : line.startsWith("-") ? "vbs-remove" : "";
                    pre.createSpan({cls, text: line + "\n"});
                }
                remainingLines -= lines.length;
            };
            if (!hunks.length) display(patch || t("No text diff available.", "没有可显示的文本差异。"));
            for (const [index, hunk] of hunks.entries()) {
                if (remainingLines <= 0) { remainingLines = -1; break; }
                if (hunk.body.trimEnd().split("\n").length <= remainingLines) action(this.detail, group === "staged" ? t("Unstage hunk", "取消暂存这段") : t("Stage hunk", "暂存这段"),
                    () => plugin.perform("hunk", selected.path, group, patch, index));
                display(hunk.body);
            }
            if (remainingLines < 0) this.detail.createEl("p", {text: t("Showing the first 1,600 lines. You can stage the entire file from the list.", "已显示前 1,600 行，可在列表中暂存整个文件。")});
        } catch (error) {
            if (request === this.request) { this.detail.empty(); this.detail.createEl("p", {text: error.message}); }
        }
    }
}
