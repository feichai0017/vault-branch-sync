import {ItemView} from "obsidian";
import {patchHunks} from "./native-git.js";
import {fileRow, panelLabel, receiveLabel, t, uploadLabel} from "./review.js";
import {hasPendingPush} from "./desktop-git.js";

export const changesViewType = "vault-branch-sync-changes";

function action(parent, title, callback) {
    const button = parent.createEl("button", {text: title, attr: {type: "button", "aria-label": title}});
    button.addEventListener("click", callback);
    return button;
}

export class ChangesView extends ItemView {
    constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.request = 0; this.openConfig = new Set(); }
    getViewType() { return changesViewType; }
    getDisplayText() { return panelLabel(); }
    getIcon() { return "git-pull-request"; }

    async onOpen() {
        this.contentEl.addClass("vbs-changes");
        this.panel = this.contentEl.createEl("fieldset", {cls: "vbs-panel"});
        this.panel.setAttribute("aria-label", panelLabel());
        const bar = this.panel.createDiv({cls: "vbs-actions"});
        action(bar, receiveLabel(), () => this.plugin.run(false));
        this.upload = action(bar, uploadLabel(0), () => this.plugin.run(true));
        this.upload.addClass("mod-cta");
        this.upload.disabled = true;
        const more = this.panel.createEl("details", {cls: "vbs-more"});
        more.createEl("summary", {text: t("More Git actions", "更多 Git 操作")});
        const extras = more.createDiv({cls: "vbs-actions"});
        action(extras, t("Commit locally", "仅提交到本机"), () => this.plugin.perform("commit"));
        action(extras, t("Push local commits", "推送已有提交"), () => this.plugin.perform("push"));
        action(extras, t("Refresh", "刷新"), () => this.refresh());
        this.branch = this.panel.createDiv({cls: "vbs-branch"});
        const bulk = this.panel.createDiv({cls: "vbs-actions vbs-bulk"});
        this.stageAll = action(bulk, t("Stage all", "全部暂存"), () => this.plugin.perform("stage-all", this.status.unstaged));
        this.unstageAll = action(bulk, t("Unstage all", "取消全部暂存"), () => this.plugin.perform("unstage-all", this.status.staged));
        this.stageAll.title = t("Select all listed changes, including settings and deletions, for the next upload.", "选中列表里的所有改动，包括配置和删除项。上传前可以取消暂存。");
        this.stageAll.disabled = this.unstageAll.disabled = true;
        this.list = this.panel.createDiv();
        this.detail = this.panel.createDiv({cls: "vbs-detail"});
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
    select(path, group) {
        this.selection = {path, group};
        if (path.startsWith(this.app.vault.configDir + "/")) this.openConfig.add(group);
        return this.refresh();
    }

    setBusy(value) { if (this.panel) this.panel.disabled = value; }

    renderGroup(group, title, entries) {
        if (!entries.length) return;
        this.list.createEl("h4", {text: title + " · " + entries.length});
        const prefix = this.app.vault.configDir + "/";
        const config = entries.filter(entry => entry.path.startsWith(prefix));
        for (const entry of entries) if (!entry.path.startsWith(prefix)) this.renderEntry(this.list, group, entry);
        if (!config.length) return;
        const details = this.list.createEl("details", {cls: "vbs-config"});
        const deletes = config.filter(entry => entry.code === "D").length;
        const count = t("Obsidian settings", "Obsidian 配置") + " · " + config.length;
        details.createEl("summary", {text: count + (deletes ? t(" · deletions ", " · 删除 ") + deletes : "")});
        details.open = this.openConfig.has(group);
        details.addEventListener("toggle", () => {
            if (!details.isConnected) return;
            if (details.open) this.openConfig.add(group);
            else this.openConfig.delete(group);
        });
        for (const entry of config) this.renderEntry(details, group, entry);
    }

    renderEntry(parent, group, entry) {
        const {path, code} = entry;
        const staged = group === "staged", conflict = group === "conflicted";
        const names = {"?": t("New", "新增"), A: t("New", "新增"), M: t("Modified", "修改"), D: t("Deleted", "删除"), T: t("Type changed", "类型变更")};
        const label = staged ? t("Unstage file", "取消暂存") : t("Stage file", "暂存文件");
        const {row} = fileRow(parent, path, conflict ? t("Conflict", "冲突") : (names[code] || code), {
            checked: staged, checkLabel: label,
            open: () => {
                if (this.selection?.path === path && this.selection.group === group) { this.selection = null; return this.refresh(); }
                return this.select(path, group);
            },
            onCheck: conflict ? null : () => this.plugin.perform(staged ? "unstage" : "stage", path)
        });
        if (conflict) action(row, t("Mark resolved", "标记已解决"), () => this.plugin.perform("stage", path));
        if (this.selection?.path === path && this.selection.group === group) {
            row.addClass("is-selected");
            row.after(this.detail);
        }
    }

    async refresh() {
        if (!this.list) return;
        const request = ++this.request;
        const plugin = this.plugin;
        if (!plugin.usesDesktopGit()) {
            this.stageAll.disabled = this.unstageAll.disabled = this.upload.disabled = true;
            this.branch.setText(t("Enable the desktop checkout in settings to review the Git index.", "请在设置中启用本地 Git 工作区。"));
            this.list.empty(); this.detail.empty(); return;
        }
        try {
            const repo = await plugin.desktop();
            const status = await repo.status();
            if (request !== this.request) return;
            const count = status.staged.length;
            let pending = false, merging = false;
            if (!count && !status.conflicted.length) {
                const [branch, merge] = await Promise.all([
                    repo.raw(["symbolic-ref", "--quiet", "HEAD"], {allowedCode: 1}), repo.hasRef("MERGE_HEAD")
                ]);
                if (request !== this.request) return;
                pending = hasPendingPush(plugin.app, branch.trim());
                merging = merge;
            }
            this.status = status;
            this.stageAll.disabled = !status.unstaged.length;
            this.unstageAll.disabled = !count;
            const label = merging ? t("Upload merge commit", "上传合并提交") : pending ? t("Retry push", "重试推送") : uploadLabel(count);
            this.upload.setText(label);
            this.upload.setAttribute("aria-label", label);
            this.upload.disabled = Boolean(status.conflicted.length || plugin.gitPrefs.disablePush || (!count && !pending && !merging));
            this.branch.setText(status.branch.replace("...", " → "));
            this.panel.appendChild(this.detail);
            this.list.empty(); this.detail.empty();
            this.renderGroup("conflicted", t("Conflicts", "冲突"), status.conflicted);
            this.renderGroup("unstaged", t("Not staged", "未暂存"), status.unstaged);
            this.renderGroup("staged", t("Staged", "已暂存"), status.staged);
            const selected = this.selection && status[this.selection.group].find(entry => entry.path === this.selection.path);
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
