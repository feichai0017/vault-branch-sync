import {getLanguage, Modal, Setting} from "obsidian";
import {isMarkdownNote} from "./compare.js";

export const t = (en, zh) => getLanguage().startsWith("zh") ? zh : en;

export const syncLabel = () => t("Sync", "同步");
export const panelLabel = () => t("Sync changes", "同步更改");

function fileRow(parent, path, status, options) {
    const row = parent.createDiv({cls: "vbs-file"});
    let checkbox;
    if (options.onCheck) {
        checkbox = row.createEl("input", {attr: {type: "checkbox", "aria-label": options.checkLabel + " · " + path}});
        checkbox.checked = Boolean(options.checked);
        checkbox.addEventListener("change", () => options.onCheck(checkbox.checked));
    }
    const name = row.createEl(options.open ? "button" : "span", {cls: "vbs-file-name"});
    name.title = path;
    if (options.open) {
        name.type = "button";
        name.setAttribute("aria-label", path);
        name.addEventListener("click", options.open);
    }
    const slash = path.lastIndexOf("/");
    name.createSpan({text: path.slice(slash + 1)});
    if (slash >= 0) name.createEl("small", {text: path.slice(0, slash)});
    const badge = row.createEl("small", {text: status, cls: "vbs-file-status"});
    return {row, checkbox, name, badge};
}

function editLabel(before, after) {
    if (!after) return t("Deleted", "删除");
    return before ? t("Modified", "修改") : t("Added", "新增");
}

function showText(el, text) {
    const paragraph = el.createEl("p");
    for (const [index, line] of text.split("\n").entries()) {
        if (index) paragraph.createEl("br");
        paragraph.appendText(line);
    }
}

function renderComparison(el, comparison, conflict = false) {
    const side = name => name === "local" ? t("This device", "本机") : "GitHub";
    if (comparison.kind === "large" || comparison.kind === "attachment") {
        el.createEl("p", {text: comparison.kind === "large"
            ? t("The text preview supports up to 512 KiB per version.", "文字预览支持每个版本最多 512 KiB。")
            : conflict ? t("This file has no text preview. Compare the two files separately.", "此文件无法预览文字差异，可分别打开两个版本查看。")
                : t("No text preview for this file. Select it to sync the whole file.", "此文件无法预览文字差异，勾选即可同步整个文件的改动。")});
        return;
    }
    if (comparison.kind === "excerpts" || comparison.kind === "line-excerpts") {
        el.createEl("p", {text: (comparison.kind === "excerpts" ? t("First differing paragraph", "首个差异段落") : t("First differing line", "首个差异行")) + " · " + comparison.number});
        for (const name of ["local", "remote"]) {
            el.createEl("strong", {text: side(name)});
            showText(el, comparison[name]);
        }
        return;
    }
    if (!comparison.changes.length) {
        el.createEl("p", {text: t("Text matches after normalizing line endings.", "统一换行格式后，两边文字一致。")});
        return;
    }
    for (const item of comparison.changes.slice(0, 80)) {
        el.createEl("strong", {text: side(item.side) + (comparison.kind === "lines" ? t(" · line ", " · 第 ") : t(" · paragraph ", " · 第 ")) + item.number +
            (comparison.kind === "lines" ? t("", " 行") : t("", " 段"))});
        showText(el, item.text.length > 3500 ? item.text.slice(0, 3500) + "…" : item.text);
    }
    if (comparison.changes.length > 80) el.createEl("p", {text: t("Showing the first 80 differences.", "已显示前 80 处差异。")});
}

function renderGitDiff(body, sections, edit) {
    let remaining = 1600, trimmed = false;
    for (const section of sections) {
        const staged = section.group === "staged";
        if (staged || sections.length > 1) body.createEl("strong", {text: staged
            ? t("Staged for sync", "已暂存，勾选后同步") : t("Additional unstaged edits", "尚未暂存的其他改动")});
        const binary = /^Binary files .* differ$/m.test(section.patch);
        if (binary || !section.patch) {
            body.createEl("p", {text: binary ? t("Binary file changed. Select the file to sync it.", "二进制文件有改动，可勾选同步。") : t("No text changes.", "没有文本差异。")});
            continue;
        }
        const parts = section.hunks.length ? section.hunks : [{body: section.patch}];
        for (const [index, {body: patch}] of parts.entries()) {
            if (remaining <= 0) { trimmed = true; break; }
            const lines = patch.trimEnd().split("\n");
            const visible = lines.slice(0, remaining);
            const full = lines.length === visible.length && visible.every(line => line.length <= 2400);
            if (section.hunks.length && full) {
                const button = body.createEl("button", {cls: "vbs-hunk", text: staged ? t("Unstage hunk", "取消暂存这段") : t("Stage hunk", "暂存这段"), attr: {type: "button"}});
                button.addEventListener("click", () => edit(section, index));
            }
            const pre = body.createEl("pre", {cls: "vbs-diff"});
            for (const line of visible) {
                const cls = line.startsWith("@@") ? "vbs-range" : line.startsWith("+") ? "vbs-add" : line.startsWith("-") ? "vbs-remove" : "";
                pre.createSpan({cls, text: (line.length > 2400 ? line.slice(0, 2400) + "…" : line) + "\n"});
            }
            remaining -= visible.length;
            if (!full) trimmed = true;
        }
    }
    if (trimmed) body.createEl("small", {text: t("Preview shortened. The file selection still applies to the full version.", "差异预览已截短，文件勾选仍适用于完整版本。")});
}

export class SyncReview extends Modal {
    constructor(app, plan, compare, finish, figures = () => []) {
        super(app);
        this.plan = plan;
        this.compare = compare;
        this.finish = finish;
        this.figures = figures;
        this.selected = new Set(plan.selected || []);
        this.conflicts = new Map();
        this.result = null;
        this.retry = Boolean(plan.pending);
        this.previewId = 0;
    }

    onOpen() {
        const selection = this.plan.selection === true;
        this.setTitle(selection ? panelLabel() : t("Resolve conflicts", "处理冲突"));
        const el = this.contentEl;
        el.addClass("vbs-review");
        if (selection) el.createEl("p", {text: this.plan.hint || t("Click a filename to see its changes. Sync receives updates first, then sends the checked files. Clear the selection to receive only.", "点文件名看差异，勾选要上传的文件。点「同步」先接收更新，再上传所选文件。清空选择可只接收。")});
        this.actions = new Setting(el)
            .addButton(b => b.setButtonText(t("Cancel", "取消")).onClick(() => this.close()))
            .addButton(b => { this.applyButton = b.setButtonText(selection ? syncLabel() : t("Continue", "继续")).setCta().onClick(() => {
                this.submit();
            }); });
        this.actions.descEl.setAttribute("aria-live", "polite");
        this.actions.settingEl.addClass("vbs-submit");
        if (!selection && this.plan.incoming.length) {
            const section = el.createEl("details");
            section.createEl("summary", {text: t("Receive from GitHub", "从 GitHub 接收") + " (" + this.plan.incoming.length + ")"});
            const list = section.createEl("ul");
            for (const change of this.plan.incoming) {
                const row = list.createEl("li", {text: editLabel(change.before, change.there) + " · " + change.path});
                this.showComparison(row, change);
            }
        }
        if (selection && this.plan.pending) {
            const {checkbox} = fileRow(el, t("Previously selected commit", "上次待同步的提交"), this.plan.pending.slice(0, 7), {
                checked: true, checkLabel: t("Include", "勾选"), onCheck: value => { this.retry = value; this.updateCount(); }
            });
            this.pendingBox = checkbox;
        }
        if (selection || this.plan.outgoing.length) this.showOutgoing(el);
        if (this.plan.externalConflicts?.length) {
            for (const {path} of this.plan.externalConflicts) {
                new Setting(el).setName(path)
                    .addButton(b => b.setButtonText(t("Open file", "打开文件")).onClick(() => this.submit("open-conflict", path)))
                    .addButton(b => b.setButtonText(t("Mark resolved", "标记已解决")).onClick(() => this.submit("mark-resolved", path)));
            }
        }
        if (selection && this.plan.gitOptions) {
            const more = el.createEl("details", {cls: "vbs-more"});
            more.createEl("summary", {text: t("More Git actions", "更多 Git 操作")});
            new Setting(more).setName(t("Save checked changes on this device", "将勾选的改动保存到本机"))
                .addButton(b => { this.commitButton = b.setButtonText(t("Commit locally", "仅提交到本机")).onClick(() => this.submit("commit")); });
            new Setting(more).setName(t("Publish all existing local commits on this branch", "将此分支上已有的本地提交全部推送"))
                .addButton(b => { this.pushButton = b.setButtonText(t("Push existing commits", "推送已有提交")).onClick(() => this.submit("push")); });
        }
        if (this.plan.conflicts.length) {
            el.createEl("h3", {text: t("Conflicts", "冲突文件")});
            if (!this.plan.native) el.createEl("p", {text: t("Choose a version for each file. Keep both saves a local copy in Sync conflicts and puts the GitHub version at the original path.",
                "逐个选择要保留的版本。选「保留两份」会把本机副本存入 Sync conflicts，原路径采用 GitHub 版本。")});
            for (const change of this.plan.conflicts) this.showConflict(el, change);
        }
        this.updateCount();
    }

    submit(action, path) {
        if (this.editing || this.closed) return;
        this.result = {selected: this.selected, conflicts: this.conflicts, retry: this.retry, action, path};
        this.close();
    }

    updateCount() {
        if (!this.actions) return;
        if (this.plan.selection) {
            this.actions.setDesc(t("Selected", "已选") + " " + this.selected.size + " / " + this.plan.outgoing.length +
                (this.retry ? t(" · includes pending commit", " · 含上次提交") : ""));
            this.applyButton.setDisabled(Boolean(this.editing || this.plan.externalConflicts?.length || (this.plan.pending && !this.retry && this.selected.size)));
            this.commitButton?.setDisabled(Boolean(this.editing || !this.selected.size || this.plan.pending));
            this.pushButton?.setDisabled(Boolean(this.editing || !this.plan.gitOptions?.push));
            return;
        }
        const unresolved = [...this.conflicts.values()].some(choice => (this.plan.requireResolution && choice === "later") ||
            (choice?.kind === "merge" && choice.sides.some(side => !side)));
        this.applyButton.setDisabled(unresolved);
        this.actions.setDesc(unresolved ? t("Choose how to resolve each conflict.", "请为每处冲突选择处理方式。") : "");

    }

    showOutgoing(el) {
        const toggles = new Map();
        const cache = new Map();
        const suggestions = el.createDiv();
        const refreshFigures = () => {
            suggestions.empty();
            const related = new Set();
            for (const path of this.selected) {
                if (!cache.has(path)) cache.set(path, this.figures(path));
                for (const figure of cache.get(path)) if (toggles.has(figure) && !this.selected.has(figure)) related.add(figure);
            }
            if (!related.size) return;
            suggestions.createEl("h4", {text: t("Changed figures linked from selected notes", "已选笔记引用的改动配图")});
            for (const path of [...related].sort()) {
                new Setting(suggestions).setName(path).addButton(b => b.setButtonText(t("Include figure", "勾选配图"))
                    .onClick(() => {
                        this.selected.add(path);
                        toggles.get(path).checked = true;
                        refreshFigures(); this.updateCount();
                    }));
            }
        };
        const setAll = value => {
            this.selected.clear();
            if (this.pendingBox) { this.pendingBox.checked = value; this.retry = value; }
            for (const [path, toggle] of toggles) {
                if (value) this.selected.add(path);
                toggle.checked = value;
            }
            refreshFigures(); this.updateCount();
        };
        new Setting(el).setName(t("Local changes", "本机改动")).setHeading()
            .addButton(b => b.setButtonText(t("Select all", "全选")).setDisabled(!this.plan.outgoing.length && !this.plan.pending).onClick(() => setAll(true)))
            .addButton(b => b.setButtonText(t("Clear selection", "清空选择")).setDisabled(!this.plan.outgoing.length && !this.plan.pending).onClick(() => setAll(false)));
        if (!this.plan.outgoing.length) el.createEl("p", {text: t("No local files to select.", "没有可勾选的本机改动。")});
        const prefix = (this.app?.vault?.configDir || ".obsidian") + "/";
        const settings = this.plan.outgoing.filter(change => change.path.startsWith(prefix));
        let config;
        if (settings.length) {
            config = el.createEl("details", {cls: "vbs-config"});
            const deleted = settings.filter(change => !change.here).length;
            config.createEl("summary", {text: t("Obsidian settings", "Obsidian 配置") + " · " + settings.length +
                (deleted ? t(" · deletions ", " · 删除 ") + deleted : "")});
        }
        for (const change of [...this.plan.outgoing].sort((a, b) => a.path.localeCompare(b.path))) {
            const group = (change.path.startsWith(prefix) ? config : el).createDiv();
            let expand;
            const select = value => {
                if (value) this.selected.add(change.path);
                else this.selected.delete(change.path);
                controls.checkbox.checked = value;
                refreshFigures(); this.updateCount();
            };
            const controls = fileRow(group, change.path, this.changeLabel(change), {
                checked: this.selected.has(change.path), checkLabel: t("Select file", "选择文件"),
                open: () => expand(), onCheck: select
            });
            toggles.set(change.path, controls.checkbox);
            expand = this.filePreview(group, change, controls, select);
            if (this.plan.focusPath === change.path) {
                if (change.path.startsWith(prefix)) config.open = true;
                void expand();
                controls.name.focus?.();
            }
        }
        if (config) el.appendChild(config);
        refreshFigures();
    }

    changeLabel(change) {
        return change.workingCode ? t("Partly staged", "部分已暂存") : editLabel(change.before, change.here);
    }

    filePreview(group, change, {name, badge}, select) {
        const body = group.createDiv({cls: "vbs-detail"});
        body.hidden = true;
        body.id = "vbs-diff-" + (++this.previewId);
        name.setAttribute("aria-controls", body.id);
        name.setAttribute("aria-expanded", "false");
        let loaded = false, generation = 0;
        const collapse = () => {
            body.hidden = true;
            name.setAttribute("aria-expanded", "false");
            generation++;
        };
        const load = async () => {
            const version = ++generation;
            const current = () => !this.closed && version === generation;
            body.setText(t("Loading changes…", "正在读取差异…"));
            try {
                if (this.plan.diff) {
                    const sections = await this.plan.diff(change);
                    if (!current()) return;
                    body.empty();
                    renderGitDiff(body, sections, async (section, index) => {
                        if (this.editing || this.closed) return;
                        this.editing = true; this.updateCount();
                        try {
                            const updated = await this.plan.editHunk(change, section, index);
                            if (this.closed) return;
                            if (!updated) {
                                select(false);
                                this.contentEl.empty();
                                this.onOpen();
                                return;
                            }
                            change = updated;
                            badge.setText(this.changeLabel(change));
                            select(change.group === "staged");
                            loaded = false;
                            if (!body.hidden) await load();
                        } catch (error) {
                            if (!this.closed) { loaded = false; body.setText(error.message); }
                        } finally {
                            this.editing = false;
                            if (!this.closed) this.updateCount();
                        }
                    });
                } else {
                    const result = await this.compare(change);
                    if (!current()) return;
                    body.empty();
                    renderComparison(body, result);
                }
                loaded = true;
            } catch (error) {
                if (current()) body.setText(error.message);
            }
        };
        return async () => {
            if (!body.hidden) { collapse(); return; }
            this.collapseFile?.();
            this.collapseFile = collapse;
            body.hidden = false;
            name.setAttribute("aria-expanded", "true");
            if (!loaded) await load();
        };
    }

    showConflict(el, change) {
        const group = el.createDiv();
        const model = this.plan.merges?.get(change.path);
        const canSend = this.plan.canSend && (!this.plan.allowedUploads || this.plan.allowedUploads.has(change.path));
        const sides = Array(model?.overlaps || 0).fill(null);
        let mergeControls;
        const states = t("This device", "本机") + " · " + editLabel(change.before, change.here) + " / GitHub · " + editLabel(change.before, change.there);
        new Setting(group).setName(change.path).setDesc(states).addDropdown(input => {
            input.addOption("later", this.plan.requireResolution ? t("Choose a resolution", "请选择处理方式") : t("Decide later", "稍后处理"));
            if (model) {
                input.addOption("merge", this.plan.requireResolution ? t("Merge paragraphs", "合并段落") : t("Merge on this device", "合并到本机"));
                if (!this.plan.requireResolution && canSend) input.addOption("merge-send", t("Merge and commit", "合并并提交"));
            }
            if (!this.plan.native) input.addOption("both", t("Keep both", "保留两份"));
            input.addOption("remote", change.there ? t("Use GitHub version", "采用 GitHub 版本") : t("Apply GitHub deletion", "采用 GitHub 的删除"));
            if (this.plan.native || (this.plan.requireResolution && canSend)) input.addOption("local", change.here ? t("Keep this device's version", "保留本机版本") : t("Keep local deletion", "采用本机的删除"));
            else if (canSend) input.addOption("local", change.here ? t("Commit local version", "提交本机版本") : t("Commit local deletion", "提交本机的删除"));
            else input.addOption("keep-local", t("Keep local change for a later commit", "保留本机改动，稍后提交"));
            const choose = value => {
                const merging = value === "merge" || value === "merge-send";
                this.conflicts.set(change.path, merging ? {kind: "merge", sides, send: value === "merge-send" || (this.plan.requireResolution && canSend)} : value);
                if (mergeControls) mergeControls.hidden = !merging;
                this.updateCount();
            };
            const initial = model?.overlaps === 0 ? (canSend && !this.plan.requireResolution ? "merge-send" : "merge") : "later";
            input.setValue(initial).onChange(choose);
            choose(initial);
            input.selectEl.setAttribute("aria-label", t("Resolve ", "处理冲突 ") + change.path);
        });
        if (model) {
            mergeControls = group.createDiv();
            mergeControls.hidden = model.overlaps > 0;
            if (!model.overlaps) mergeControls.createEl("p", {text: t("Independent edits will be combined. You can commit the result later.",
                "两端改动可以自动合并。合并到本机后，可在下次预览时勾选提交。")});
            for (const part of model.parts.filter(item => !item.lines)) {
                const hunk = mergeControls.createDiv();
                hunk.createEl("strong", {text: t("Overlapping edit at base line ", "重叠修改，共同版本第 ") + part.line});
                for (const [key, label] of [["base", t("Last synced", "上次同步")], ["local", t("This device", "本机")], ["remote", "GitHub"]]) {
                    hunk.createEl("small", {text: label});
                    hunk.createEl("pre", {text: part[key].length ? part[key].join("\n") : t("(no lines)", "（无内容）")});
                }
                new Setting(hunk).setName(t("Keep in merged note", "此处保留")).addDropdown(control => {
                    control.addOption("", t("Choose a version", "请选择"))
                        .addOption("local", t("This device", "本机")).addOption("remote", "GitHub")
                        .onChange(value => { sides[part.index] = value || null; this.updateCount(); });
                });
            }
        }
        this.showComparison(group, change);
    }

    showComparison(group, change) {
        if (!isMarkdownNote(change.path)) return;
        const details = group.createEl("details");
        details.createEl("summary", {text: t("Compare paragraphs", "比较段落")});
        const body = details.createDiv();
        let loaded = false;
        details.addEventListener("toggle", async () => {
            if (!details.open || loaded) return;
            loaded = true;
            body.setText(t("Loading versions…", "正在读取两个版本…"));
            try {
                const comparison = await this.compare(change);
                body.empty();
                renderComparison(body, comparison, true);
            } catch (error) {
                loaded = false;
                body.setText(error.message);
            }
        });
        return details;
    }

    onClose() {
        this.closed = true;
        this.contentEl.empty();
        this.finish(this.result);
    }
}
