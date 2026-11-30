import {Notice, Platform, Plugin, PluginSettingTab, Setting, TextFileView, TFolder, arrayBufferToBase64, getLanguage, moment, parseLinktext, requestUrl, setTooltip} from "obsidian";
import {pendingReceive, pendingSync, pushCurrent, syncStaged} from "./desktop-git.js";
import {resolveGitConflicts} from "./native-conflicts.js";
import {reviewSelection} from "./selection.js";
import {VaultGit} from "./native-git.js";
import {RetiredGitView, retiredViewType} from "./retired-view.js";
import {relatedFigures} from "./attachments.js";
import {compareNote, isMarkdownNote} from "./compare.js";
import {NoteHistory} from "./history-modal.js";
import {panelLabel, SyncReview, t} from "./review.js";
import {HeadMoved, synchronize} from "./engine.js";
import {GitHub} from "./github.js";
import {branchName, fileScope, repositoryName, sameTarget} from "./target.js";

const connectionKey = "vault-branch-sync.connection.v1";
const baselineKey = "vault-branch-sync.baseline.v1";
const autoKey = "vault-branch-sync.auto-receive";
const statusKey = "vault-branch-sync.last-sync";
const desktopGitKey = "vault-branch-sync.desktop-git";
const gitPrefsKey = "vault-branch-sync.git-options.v1";
const tokenPage = "https://github.com/settings/personal-access-tokens/new?name=Vault%20Branch%20Sync&contents=write";

function vaultFiles(app, scope) {
    const vault = app.vault, disk = vault.adapter;
    const isConfig = path => path === scope.configDir || path.startsWith(scope.configDir + "/");
    return {
        async list(dir) {
            if (isConfig(dir)) return disk.list(dir);
            const folder = dir ? vault.getFolderByPath(dir) : vault.getRoot();
            const files = [], folders = [];
            for (const item of folder?.children || []) (item instanceof TFolder ? folders : files).push(item.path);
            const rule = (dir ? dir + "/" : "") + ".gitignore";
            if (await disk.exists(rule)) files.push(rule);
            if (!dir && scope.settings && !folders.includes(scope.configDir) && await disk.exists(scope.configDir)) folders.push(scope.configDir);
            return {files, folders};
        },
        stat: path => disk.stat(path), exists: path => disk.exists(path),
        read: path => disk.read(path), readBinary: path => disk.readBinary(path),
        async mergeText(path, original, merged) {
            const file = vault.getFileByPath(path);
            if (!file) throw new Error("Moved during merge: " + path);
            await vault.process(file, current => {
                if (current !== original) throw new Error("Edited during merge: " + path);
                return merged;
            });
        },
        async flush(path) {
            const view = app.workspace.getActiveViewOfType(TextFileView);
            if (view?.file && (!path || view.file.path === path)) await view.save(false);
        },
        mkdir: path => isConfig(path) ? disk.mkdir(path) : vault.createFolder(path),
        writeBinary(path, bytes) {
            if (isConfig(path)) return disk.writeBinary(path, bytes);
            const file = vault.getFileByPath(path);
            if (file) return vault.modifyBinary(file, bytes);
            return vault.createBinary(path, bytes);
        },
        trashLocal(path) {
            const file = vault.getFileByPath(path);
            return file ? vault.trash(file, false) : disk.trashLocal(path);
        }
    };
}

class Settings extends PluginSettingTab {
    constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
    display() {
        const el = this.containerEl, plugin = this.plugin, current = plugin.connection();
        el.empty();
        const native = plugin.usesDesktopGit();
        if (!Platform.isMobile) {
            new Setting(el).setName(t("Use system Git on this device", "在这台设备使用系统 Git"))
                .setDesc(t("Review changes and stage files with the system Git installed on this computer.", "用这台电脑的系统 Git 查看差异、暂存和同步笔记。"))
                .addToggle(toggle => toggle.setValue(native).onChange(async value => {
                    try {
                        if (plugin.busy) throw new Error(t("Wait for the current sync to finish.", "请等当前同步完成。"));
                        if (value) await plugin.desktop();
                        this.app.saveLocalStorage(desktopGitKey, value);
                        plugin.native = value; plugin.scheduleReceive();
                    } catch (error) { new Notice(error.message, 9000); }
                    this.display();
                }));
        }
        if (native) {
            new Setting(el).setName(t("Pull when opening this vault", "打开笔记库时拉取"))
                .setDesc(t("Fast-forward a clean checkout on startup. If you have local changes or the branches have diverged, open the sync panel.", "启动时会快进干净的工作区。有本地改动或分支分叉时，可打开同步面板处理。"))
                .addToggle(toggle => toggle.setValue(plugin.gitPrefs.pullOnOpen).onChange(value => plugin.setGitPref("pullOnOpen", value)));
            new Setting(el).setName(t("Commit message", "提交说明")).setDesc(t("Use {{date}} for the current date and time.", "用 {{date}} 插入当前日期和时间。"))
                .addText(input => input.setValue(plugin.gitPrefs.message).onChange(value => plugin.setGitPref("message", value)));
            new Setting(el).setName(t("Allow pushing this checkout", "允许推送本地提交"))
                .addToggle(toggle => toggle.setValue(!plugin.gitPrefs.disablePush).onChange(value => plugin.setGitPref("disablePush", !value)));
        } else this.showConnection(el, plugin, current);
        if (!native) new Setting(el).setName(t("Receive when opening or returning to this vault", "打开笔记库或回到前台时自动接收"))
            .setDesc(t("On this device, download GitHub changes and leave conflicts for review. Uploads are always manual.",
                "此设备会自动接收 GitHub 更新，遇到冲突留待你选择。上传仍由你手动发起。"))
            .addToggle(toggle => toggle.setValue(plugin.autoEnabled()).onChange(value => {
                this.app.saveLocalStorage(autoKey, value);
                plugin.scheduleReceive();
            }));
        this.statusSetting = new Setting(el).setName(t("Sync status on this device", "本设备同步状态"));
        plugin.refreshStatus();
    }

    showConnection(el, plugin, current) {
        let repoInput, branchInput, tokenInput, share = current?.settings ?? false;
        new Setting(el).setName(t("Private GitHub repository", "GitHub 私有仓库"))
            .setDesc(t("Use a repository for your vault. Enter owner/name or its GitHub URL.", "填写笔记仓库的 owner/name 或 GitHub 地址。"))
            .addText(input => {repoInput = input; input.setPlaceholder("owner/my-notes").setValue(current?.repository || "");});
        new Setting(el).setName(t("Branch", "分支"))
            .setDesc(t("Leave blank to use the repository's default branch.", "留空时使用仓库默认分支。"))
            .addText(input => {branchInput = input; input.setPlaceholder(t("Default branch", "默认分支")).setValue(current?.branch || "");});
        const tokenSetting = new Setting(el).setName(t("GitHub token", "GitHub 令牌"));
        tokenSetting.descEl.appendText(t("Choose only your vault repository and grant Contents read and write. ", "只选择自己的笔记仓库，授予 Contents 读写权限。"));
        tokenSetting.descEl.createEl("a", {text: t("Create a fine-grained token on GitHub", "到 GitHub 创建细粒度令牌"), href: tokenPage});
        tokenSetting.addText(input => {
                tokenInput = input;
                input.inputEl.type = "password"; input.inputEl.autocomplete = "off"; input.inputEl.spellcheck = false;
                input.setPlaceholder(current ? t("Saved on this device", "本设备已保存") : t("Paste token", "粘贴令牌"));
            });
        new Setting(el).setName(t("Include settings and themes", "同步常用设置与主题"))
            .setDesc(t("Also sync appearance, hotkeys, themes and CSS snippets in this vault's configuration folder. Close and reopen the vault to apply downloaded appearance changes.",
                "同时同步外观、快捷键、主题和 CSS 片段。接收后重新打开库即可加载外观。"))
            .addToggle(toggle => toggle.setValue(share).onChange(value => { share = value; }));
        new Setting(el).setName(t("Connect this device", "连接本设备"))
            .setDesc(t("A new connection starts with a download. Later you can choose which files to commit.",
                "新连接首次只接收，之后可以选择要提交的文件。"))
            .addButton(button => button.setButtonText(t("Save connection", "保存连接")).setCta().onClick(async () => {
                if (plugin.busy) return;
                button.setDisabled(true);
                try {
                    await plugin.connect(repoInput.getValue(), branchInput.getValue(), tokenInput.getValue(), share);
                    tokenInput.setValue(""); this.display();
                    new Notice(t("Connected. Open the sync panel to download the branch.", "已连接。打开同步面板接收这个分支。"));
                } catch (error) { new Notice(error.message, 10000); }
                finally {button.setDisabled(false);}
            }));
    }

    hide() { this.statusSetting = null; }
}

export default class VaultBranchSync extends Plugin {
    async onload() {
        this.busy = false;
        this.active = true;
        this.ready = false;
        if (!Platform.isMobile) await this.prepareDesktop();
        this.settingsTab = new Settings(this.app, this);
        this.addSettingTab(this.settingsTab);
        this.addCommand({id: "open-changes", name: t("Open sync panel", "打开同步面板"), callback: () => this.openChanges()});
        if (!Platform.isMobile) {
            this.statusBar = this.addStatusBarItem();
            this.addCommand({id: "sync-all", name: t("Commit and sync the entire checkout", "提交并同步整个工作区"),
                checkCallback: checking => {
                    if (!this.usesDesktopGit()) return false;
                    if (!checking) void this.perform("all");
                    return true;
                }});
        }
        this.registerView(retiredViewType, leaf => new RetiredGitView(leaf));
        this.ribbon = this.addRibbonIcon("refresh-cw", t("Sync vault with GitHub", "同步笔记到 GitHub"), () => this.openChanges());
        this.registerObsidianProtocolHandler("vault-branch-sync", () => this.openChanges());
        this.refreshStatus();
        this.addCommand({id: "sync", name: t("Sync with GitHub", "与 GitHub 同步"), callback: () => this.openChanges()});
        this.addCommand({id: "receive", name: t("Receive changes from GitHub", "仅接收 GitHub 更新"), callback: () => this.run(false)});
        if (!Platform.isMobile) this.addCommand({id: "git-diff", name: t("View Git diff for current file", "查看当前文件的 Git 差异"),
            checkCallback: checking => {
                if (!this.usesDesktopGit() || !this.app.workspace.getActiveFile()) return false;
                if (!checking) void this.openChanges(this.app.workspace.getActiveFile().path);
                return true;
            }});
        this.addCommand({id: "show-status", name: t("Show sync status", "查看同步状态"), callback: () => new Notice(this.statusText(), 8000)});
        const historyTitle = t("View note history", "查看本篇笔记历史");
        this.addCommand({id: "note-history", name: historyTitle, checkCallback: checking => {
            const file = this.app.workspace.getActiveFile();
            if (!file || !isMarkdownNote(file.path)) return false;
            if (!checking) this.openHistory(file);
            return true;
        }});
        this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
            if (file.extension && isMarkdownNote(file.path)) menu.addItem(item => item.setTitle(historyTitle)
                .setIcon("history").onClick(() => this.openHistory(file)));
        }));
        this.app.workspace.onLayoutReady(() => {
            if (!this.active) return;
            this.app.workspace.detachLeavesOfType(retiredViewType);
            this.doc = this.app.workspace.containerEl.ownerDocument;
            this.win = this.doc.defaultView;
            this.ready = true;
            this.registerDomEvent(this.doc, "visibilitychange", () => this.scheduleReceive());
            this.registerDomEvent(this.win, "focus", () => this.scheduleReceive());
            this.scheduleReceive();
            if (this.usesDesktopGit() && this.gitPrefs.pullOnOpen && !this.app.plugins?.enabledPlugins?.has("obsidian-git")) void this.perform("startup");
        });
    }

    onunload() {
        this.active = false;
        this.win?.clearTimeout(this.autoTimer);
        this.reviewModal?.close();
        this.historyModal?.close();
    }

    autoEnabled() { return this.app.loadLocalStorage(autoKey) === true; }

    async prepareDesktop() {
        const disk = this.app.vault.adapter;
        const choice = this.app.loadLocalStorage(desktopGitKey);
        this.native = choice ?? (!this.connection() && await disk.exists(".git"));
        this.gitPrefs = this.app.loadLocalStorage(gitPrefsKey);
        if (this.gitPrefs) return;
        let previous = {};
        if (choice === true && await disk.exists(this.app.vault.configDir + "/plugins/obsidian-git/data.json")) {
            try { previous = JSON.parse(await disk.read(this.app.vault.configDir + "/plugins/obsidian-git/data.json")); }
            catch { /* Missing preferences do not affect the checkout. */ }
        }
        this.gitPrefs = {message: previous.commitMessage || t("Sync notes {{date}}", "同步笔记 {{date}}"),
            dateFormat: previous.commitDateFormat || "YYYY-MM-DD HH:mm:ss",
            pullOnOpen: previous.autoPullOnBoot === true, disablePush: previous.disablePush === true};
        this.app.saveLocalStorage(gitPrefsKey, this.gitPrefs);
    }

    setGitPref(key, value) {
        this.gitPrefs[key] = value;
        this.app.saveLocalStorage(gitPrefsKey, this.gitPrefs);
    }

    usesDesktopGit() { return !Platform.isMobile && this.native === true; }

    async desktop() {
        const disk = this.app.vault.adapter;
        if (Platform.isMobile || !disk.getBasePath || !await disk.exists(".git")) {
            throw new Error(t("Open a vault whose root is a Git checkout, or use a GitHub connection.", "请打开根目录含有 .git 的笔记库，或在设置中使用 GitHub 连接。"));
        }
        this.repo ??= new VaultGit(disk.getBasePath());
        await this.repo.verifyRoot();
        return this.repo;
    }

    openChanges(path) {
        return this.usesDesktopGit() ? this.perform("panel", path) : this.run(true);
    }

    figureChoices(files) {
        const eligible = new Set(files.filter(change => change.here).map(change => change.path));
        const {metadataCache, vault} = this.app;
        const meta = path => {
            const file = vault.getFileByPath(path);
            return file && metadataCache.getFileCache(file);
        };
        return path => relatedFigures(path, eligible, meta(path),
            (link, source) => metadataCache.getFirstLinkpathDest(parseLinktext(link).path, source)?.path,
            path => /\.excalidraw(?:\.md)?$/i.test(path) ||
                Boolean(/\.md$/i.test(path) && meta(path)?.frontmatter?.["excalidraw-plugin"]));
    }

    showReview(plan, compare, figures) {
        if (!this.active) return null;
        return new Promise(finish => {
            this.reviewModal = new SyncReview(this.app, plan, compare, result => {
                this.reviewModal = null;
                finish(result);
            }, figures);
            this.reviewModal.open();
        });
    }

    async perform(action, ...args) {
        if (!this.usesDesktopGit() || !this.active) return;
        if (this.busy) { if (action !== "startup") new Notice(t("A Git operation is in progress.", "正在执行 Git 操作。")); return; }
        this.busy = true;
        try {
            const git = await this.desktop();
            const view = this.app.workspace.getActiveViewOfType(TextFileView);
            if (view?.file) await view.save(false);
            if (this.gitPrefs.disablePush && ["push", "all"].includes(action)) {
                throw new Error(t("Pushing is disabled in Vault Branch Sync settings.", "Vault Branch Sync 设置已禁用推送。"));
            }
            const template = this.gitPrefs.message.trim() || t("Sync vault changes", "同步笔记");
            const message = template.replaceAll("{{date}}", moment().format(this.gitPrefs.dateFormat));
            let result;
            switch (action) {
                case "stage": await git.stage(args[0]); break;
                case "unstage": await git.unstage(args[0]); break;
                case "stage-all": await git.setAllStaged(true, args[0]); break;
                case "unstage-all": await git.setAllStaged(false, args[0]); break;
                case "hunk": await git.applyHunk(...args); break;
                case "panel":
                case "sync": {
                    const disk = this.app.vault.adapter;
                    const options = {pushEnabled: !this.gitPrefs.disablePush,
                        resolve: drafts => resolveGitConflicts(git, disk, drafts, (plan, compare) => this.showReview(plan, compare))};
                    if (action === "panel") {
                        const plan = await git.selection(disk);
                        if (pendingReceive(this.app, plan.branch)) {
                            plan.resolving = true; plan.outgoing = []; plan.selected = []; plan.externalConflicts = [];
                        }
                        if (plan.externalConflicts?.length) {
                            plan.openConflict = async path => {
                                const file = this.app.vault.getFileByPath(path);
                                if (file) await this.app.workspace.getLeaf("tab").openFile(file);
                            };
                        }
                        const pending = pendingSync(this.app, plan.branch);
                        const focusPath = args[0];
                        if (focusPath && !plan.resolving && !plan.outgoing.some(row => row.path === focusPath)) {
                            new Notice(t("This file has no Git changes.", "这份文件没有 Git 改动。"));
                        }
                        Object.assign(plan, {selection: true, pending: pending?.sha, focusPath, incoming: [], conflicts: [],
                            diff: row => git.diffSections(row),
                            editHunk: (row, section, index) => git.editSelectionHunk(plan, row, section, index, disk),
                            gitOptions: plan.resolving ? null : {push: !this.gitPrefs.disablePush},
                            hint: plan.externalConflicts?.length ? t("This checkout has a conflict from another Git operation. Review the files below and finish that operation before syncing.", "其他 Git 操作留下了冲突。请核对下面的文件，完成原操作后再同步。") :
                                plan.resolving ? t("Sync to continue resolving the pending merge.", "点「同步」继续处理尚未完成的合并。") : undefined});
                        const choice = await this.showReview(plan, undefined, this.figureChoices(plan.outgoing));
                        if (!choice || !this.active) break;
                        if (choice.action === "open-conflict") { await plan.openConflict(choice.path); break; }
                        if (choice.action === "mark-resolved") {
                            if (plan.externalConflicts?.some(entry => entry.path === choice.path) &&
                                (await git.status()).conflicted.some(entry => entry.path === choice.path) &&
                                await git.head() === plan.head && (await git.raw(["symbolic-ref", "--quiet", "HEAD"])).trim() === plan.branch) {
                                await git.stage(choice.path);
                                result = t("Marked resolved: ", "已标记解决 ") + choice.path;
                            }
                            break;
                        }
                        if (choice.action === "commit") {
                            if (!choice.selected.size || pending || plan.resolving) break;
                            await git.applySelection(plan, choice.selected, disk);
                            result = t("Committed ", "已提交到本机 ") + (await git.commit(message)).slice(0, 7);
                            break;
                        }
                        if (choice.action === "push") {
                            if (this.gitPrefs.disablePush || plan.resolving) break;
                            await git.verifySelection(plan);
                            result = await pushCurrent(this.app, git);
                            break;
                        }
                        options.retry = choice.retry;
                        options.expected = choice.selected;
                        if (!plan.resolving) options.apply = () => git.applySelection(plan, choice.selected, disk);
                    }
                    result = await syncStaged(this.app, git, message, options);
                    break;
                }
                case "push": result = await pushCurrent(this.app, git); break;
                case "commit":
                    if ((await git.status()).conflicted.length) throw new Error(t("Resolve conflicts first.", "请先解决合并冲突。"));
                    result = t("Committed ", "已提交 ") + (await git.commit(message)).slice(0, 7);
                    break;
                case "pull":
                    try { await git.pull(); }
                    catch (error) {
                        if ((await git.status()).conflicted.length) throw new Error(t("Pull needs a merge. Open the conflicted files, edit, stage and sync.", "拉取遇到冲突。打开冲突文件，整理正文并标记已解决，再上传。"));
                        throw error;
                    }
                    result = t("Pull complete.", "拉取完成。");
                    break;
                case "startup": {
                    const status = await git.status();
                    if (status.staged.length || status.unstaged.length || status.conflicted.length || await git.hasRef("MERGE_HEAD")) return;
                    await git.pull(true);
                    break;
                }
                case "all": {
                    await git.upstream();
                    const status = await git.status();
                    if (status.conflicted.length) throw new Error(t("Resolve conflicts before syncing the checkout.", "请先解决冲突，再同步整个工作区。"));
                    if (status.staged.length || status.unstaged.length || await git.hasRef("MERGE_HEAD")) {
                        await git.raw(["add", "-A", "--", "."]);
                        await git.commit(message);
                    }
                    await git.pull();
                    result = await pushCurrent(this.app, git);
                    break;
                }
            }
            if (result && this.active) new Notice(result, 7000);
            this.gitError = null;
        } catch (error) {
            this.gitError = error.message;
            if (this.active && action !== "startup") new Notice(error.message, 10000);
        } finally {
            this.busy = false;
            if (this.active) this.refreshStatus();
        }
    }

    scheduleReceive() {
        if (!this.ready || !this.active) return;
        this.win.clearTimeout(this.autoTimer);
        if (this.usesDesktopGit() || this.doc.hidden || this.busy || !this.autoEnabled() || !this.connection()) return;
        // iOS can signal both visibility and focus for the same foreground transition.
        this.autoTimer = this.win.setTimeout(() => {
            if (this.active && !this.doc.hidden && !this.busy && this.autoEnabled()) void this.run(false, true);
        }, 300);
    }

    statusText() {
        if (this.usesDesktopGit()) return this.gitError || t("System Git · Select files in the sync panel.", "系统 Git · 打开同步面板，勾选文件后点「同步」。");
        const status = this.app.loadLocalStorage(statusKey);
        let text = t("No sync recorded on this device yet.", "本设备尚无同步记录。");
        if (status?.lastSuccess) text = t("Last successful sync", "上次成功同步") + " · " + new Date(status.lastSuccess).toLocaleString(getLanguage());
        else if (status) text = t("Last check reached GitHub", "上次检查已连通 GitHub");
        if (status) {
            text += t(" | Last check: received ", " | 上次检查接收 ") + status.received + t(", committed ", "，提交 ") + status.sent;
            if (status.deferred) text += t(", conflicts to review ", "，待处理冲突 ") + status.deferred;
            if (status.merged) text += t(", merged ", "，已合并 ") + status.merged;
        }
        if (this.lastError) text += " | " + this.lastError;
        return text;
    }

    refreshStatus() {
        const text = this.statusText();
        if (this.ribbon) setTooltip(this.ribbon, panelLabel(), {placement: "right"});
        this.settingsTab?.statusSetting?.setDesc(text);
        if (this.statusBar) {
            if (this.usesDesktopGit()) {
                this.statusBar.setText("Git");
                this.statusBar.setAttribute("aria-label", text);
                this.statusBar.title = text;
                return;
            }
            const status = this.app.loadLocalStorage(statusKey);
            const stamp = status?.lastChecked || status?.lastSuccess;
            const time = stamp ? new Date(stamp).toLocaleTimeString(getLanguage(), {hour: "2-digit", minute: "2-digit"}) : "—";
            this.statusBar.setText(this.connection() ? "GitHub · " + time + (status?.deferred || this.lastError ? " ⚠" : "") : "");
            this.statusBar.setAttribute("aria-label", text);
            this.statusBar.title = text;
        }
    }

    connection() { return this.app.loadLocalStorage(connectionKey); }

    async openHistory(file) {
        if (this.usesDesktopGit()) {
            try {
                const repo = await this.desktop();
                this.historyModal?.close();
                this.historyModal = new NoteHistory(this.app, file, repo, t("Git note history", "单篇 Git 历史"));
                this.historyModal.open();
            } catch (error) { new Notice(error.message, 8000); }
            return;
        }
        const target = this.connection();
        const token = target && this.app.secretStorage.getSecret(target.secretId);
        if (!token) {
            new Notice(t("Connect this device in Settings → Vault Branch Sync first.", "请先到「设置 → Vault Branch Sync」连接本设备。"));
            return;
        }
        this.historyModal?.close();
        const api = this.client(target, token, fileScope(target.settings, this.app.vault.configDir));
        this.historyModal = new NoteHistory(this.app, file, api);
        this.historyModal.open();
    }

    client(target, token, scope) {
        return new GitHub(target, token, async options => {
            try {return await requestUrl(options);}
            catch {throw new Error(t("Could not reach GitHub. You can keep editing offline and retry later.",
                "暂时连不上 GitHub，可以继续离线记录，联网后再次同步。"));}
        }, arrayBufferToBase64, scope);
    }

    async connect(name, branchValue, tokenValue, settings) {
        this.busy = true;
        try {
            const previous = this.connection(), repository = repositoryName(name);
            const target = {repository, branch: branchValue.trim() ? branchName(branchValue) : ""};
            const sameRepository = previous?.repository?.toLowerCase() === repository.toLowerCase();
            const token = tokenValue.trim() || (sameRepository && this.app.secretStorage.getSecret(previous.secretId));
            if (!token) throw new Error(t("A token is required for this repository.", "请为这个仓库填写访问令牌。"));
            const client = this.client(target, token, fileScope(settings, this.app.vault.configDir));
            const info = await client.repository();
            await client.head();
            target.repository = info.full_name;
            target.branch = client.branch;
            const secretId = previous?.secretId || "vault-branch-sync-" + crypto.randomUUID();
            this.app.secretStorage.setSecret(secretId, token);
            this.app.saveLocalStorage(connectionKey, {...target, secretId, settings});
            if (!sameTarget(previous, target) || previous?.settings !== settings) {
                this.app.saveLocalStorage(baselineKey, null);
                this.app.saveLocalStorage(statusKey, null);
            }
            this.lastError = null;
            this.refreshStatus();
        } finally {this.busy = false;}
        this.scheduleReceive();
    }

    async run(send, automatic = false) {
        if (this.busy || !this.active) {
            if (!automatic && this.active) new Notice(t("A sync or connection check is already running.", "正在同步或检查连接。"));
            return;
        }
        if (this.usesDesktopGit()) {
            if (!automatic) await this.perform(send ? "sync" : "pull");
            return;
        }
        const connection = this.connection();
        if (!connection) {
            if (!automatic) new Notice(t("Open Settings → Vault Branch Sync to connect a private GitHub repository.",
                "请先在「设置 → Vault Branch Sync」连接自己的 GitHub 私有仓库。"), 9000);
            return;
        }
        this.busy = true;
        let notice;
        try {
            const token = this.app.secretStorage.getSecret(connection.secretId);
            if (!token) throw new Error(t("Reconnect in settings to restore this device's token.", "请在设置里重新连接，保存本设备的令牌。"));
            const target = {repository: connection.repository, branch: connection.branch};
            const scope = fileScope(connection.settings, this.app.vault.configDir);
            const api = this.client(target, token, scope), adapter = vaultFiles(this.app, scope);
            if (!automatic) notice = new Notice(t("Reading branch…", "正在读取分支…"), 0);
            const show = plan => {
                if (!this.active) return null;
                if (automatic) return {selected: new Set(), conflicts: new Map()};
                return this.showReview(plan, change => compareNote(change, adapter, api, plan.remoteSize(change.path)),
                    this.figureChoices(plan.outgoing));
            };
            const manualPanel = send && !automatic;
            const review = manualPanel ? reviewSelection(show) : show;
            for (let attempt = 0; attempt < 2; attempt++) {
                try {
                    const result = await synchronize({adapter, api, scope, target, send: send && !automatic, fastReceive: automatic, manualPanel, review,
                        state: this.app.loadLocalStorage(baselineKey), save: value => this.app.saveLocalStorage(baselineKey, value),
                        progress: message => notice?.setMessage(message)
                    });
                    if (result.canceled) {
                        if (this.active && !automatic) new Notice(t("Sync canceled.", "已取消同步。"));
                        return;
                    }
                    const previous = this.app.loadLocalStorage(statusKey);
                    const {received, sent, deferred} = result;
                    const lastChecked = Date.now();
                    this.app.saveLocalStorage(statusKey, {
                        lastChecked, lastSuccess: received || sent || !deferred ? lastChecked : previous?.lastSuccess ?? null,
                        received, sent, deferred, merged: result.merged || 0
                    });
                    this.lastError = null;
                    this.refreshStatus();
                    if (this.active && (!automatic || received || (deferred && deferred !== previous?.deferred))) {
                        let message = result.first ? t("First download complete", "首次接收完成") : t("Sync finished", "同步完成");
                        message += t(" · Received ", " · 接收 ") + received + t(", committed ", "，提交 ") + sent;
                        if (deferred) message += t(" · Review conflicts: ", " · 待处理冲突 ") + deferred;
                        if (result.merged) message += t(" · Merged ", " · 已合并 ") + result.merged;
                        if (result.copies) message += t(" · Local copies in Sync conflicts", " · 本机副本已存入 Sync conflicts");
                        new Notice(message, 8000);
                    }
                    return;
                } catch (error) {
                    if (!(error instanceof HeadMoved) || attempt || !this.active) throw error;
                    notice?.setMessage(t("Another device pushed. Comparing again…", "另一台设备刚刚推送，正在重新比较…"));
                }
            }
        } catch (error) {
            this.lastError = error.message;
            this.refreshStatus();
            if (this.active && !automatic) new Notice(error.message, 10000);
        } finally {
            notice?.hide();
            this.busy = false;
        }
    }
}
