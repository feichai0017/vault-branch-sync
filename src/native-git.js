import {t} from "./review.js";

const conflicts = new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);
const previewLimit = 1024 * 1024;

function vaultPath(path) {
    if (typeof path !== "string" || !path || path.includes("\0") || /^(?:\/|[a-z]:[\\/])/i.test(path) ||
        path.split(/[\\/]/).some(part => part === ".." || part.toLowerCase() === ".git")) {
        throw new Error(t("Invalid vault path.", "无效的笔记库路径。"));
    }
    return path;
}

export function patchHunks(patch) {
    const start = patch.search(/^@@ /m);
    if (start < 0 || /^(?:new file mode|deleted file mode|old mode|new mode) /m.test(patch.slice(0, start)) ||
        patch.includes("\uFFFD") || patch.includes("\0")) return [];
    return patch.slice(start).split(/(?=^@@ )/m).map(body => ({body, patch: patch.slice(0, start) + body}));
}

async function stamp(adapter, path) {
    const stat = await adapter.stat(path);
    return stat ? [stat.type, stat.size, stat.mtime, stat.ctime].join("/") : null;
}

export class VaultGit {
    constructor(root) { this.root = root; }

    raw(args, options = {}) {
        // Obsidian Mobile has no Node runtime. Only a desktop checkout calls this method.
        const {execFile} = require("child_process");
        return new Promise((resolve, reject) => {
            const proc = execFile("git", ["--no-pager", "--literal-pathspecs", ...args], {
                cwd: this.root, windowsHide: true, timeout: 120000,
                encoding: options.binary ? "buffer" : "utf8", maxBuffer: options.limit || 16 * 1024 * 1024,
                env: {...process.env, ...(options.index ? {GIT_INDEX_FILE: options.index} : {}), GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0", GIT_MERGE_AUTOEDIT: "no"}
            }, (err, stdout, stderr) => {
                if (!err || err.code === options.allowedCode && options.allowedCode !== undefined) return resolve(stdout);
                let message = String(stderr || "").trim().replace(/(https?:\/\/)[^/\s@]+@/gi, "$1");
                if (err.code === "ENOENT") message = t("Install Git and reopen Obsidian.", "请先安装系统 Git，再打开 Obsidian。");
                if (err.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") message = t("Too large to display. You can still stage the whole file.", "内容过大，无法显示。仍可暂存整个文件。");
                const problem = new Error(message.slice(-1500) || t("Git did not complete this operation.", "Git 未能完成操作。"));
                problem.code = err.code;
                reject(problem);
            });
            proc.stdin.on("error", () => {}); // Git can exit before reading a stale patch.
            proc.stdin.end(options.input);
        });
    }

    async verifyRoot() {
        const prefix = await this.raw(["rev-parse", "--show-prefix"]);
        const inside = await this.raw(["rev-parse", "--is-inside-work-tree"]);
        if (prefix.replace(/\r?\n$/, "") !== "" || inside.trim() !== "true") {
            throw new Error(t("Open the root of a Git checkout as the vault.", "请把 Git 工作区的根目录作为笔记库打开。"));
        }
    }

    async status() {
        const output = await this.raw(["status", "--porcelain=v1", "-z", "--branch", "--no-renames", "--untracked-files=all"]);
        const result = {branch: "", staged: [], unstaged: [], conflicted: []};
        for (const line of output.split("\0")) {
            if (!line) continue;
            if (line.startsWith("## ")) { result.branch = line.slice(3); continue; }
            const xy = line.slice(0, 2), path = line.slice(3);
            if (conflicts.has(xy)) result.conflicted.push({path, code: xy});
            else {
                if (xy[0] !== " " && xy[0] !== "?") result.staged.push({path, code: xy[0]});
                if (xy[1] !== " ") result.unstaged.push({path, code: xy[1]});
            }
        }
        return result;
    }

    async hasRef(ref) {
        try { await this.raw(["rev-parse", "--verify", "--quiet", ref]); return true; }
        catch (error) { if (error.code === 1) return false; throw error; }
    }

    stage(path) { return this.raw(["add", "-A", "--", vaultPath(path)]); }

    async unstage(path) {
        vaultPath(path);
        if (await this.hasRef("HEAD")) return this.raw(["restore", "--staged", "--", path]);
        return this.raw(["rm", "--cached", "-f", "--", path]);
    }

    async setAllStaged(staged, reviewed) {
        if (!reviewed.length) return;
        const group = staged ? "unstaged" : "staged";
        const current = (await this.status())[group];
        const paths = new Map(reviewed.map(entry => [vaultPath(entry.path), entry.code]));
        if (paths.size !== current.length || current.some(entry => paths.get(entry.path) !== entry.code)) {
            throw new Error(t("The file list changed. Review the refreshed list and try again.", "文件列表已变化，请核对刷新后的列表再操作。"));
        }
        // NUL-delimited literal pathspecs cover deletions and unusual names in a single index update.
        return this.setPathsStaged(staged, [...paths.keys()]);
    }

    async setPathsStaged(staged, paths) {
        if (!paths.length) return;
        const input = paths.map(vaultPath).join("\0") + "\0";
        let args = ["add", "-A"];
        if (!staged) args = await this.hasRef("HEAD") ? ["restore", "--staged"] : ["rm", "--cached", "-f"];
        await this.raw([...args, "--pathspec-from-file=-", "--pathspec-file-nul"], {input});
    }

    async diff(path, group, code) {
        vaultPath(path);
        const args = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--submodule=short"];
        if (group === "unstaged" && code === "?") {
            return this.raw([...args, "--no-index", "--", "/dev/null", path], {allowedCode: 1, limit: previewLimit});
        }
        if (group === "staged") args.push("--cached");
        return this.raw([...args, "--", path], {limit: previewLimit});
    }

    async applyHunk(path, group, reviewed, which) {
        const current = await this.diff(path, group);
        const hunk = current === reviewed && patchHunks(current)[which];
        if (!hunk) throw new Error(t("This diff changed. Review it again.", "这份差异已经变化，请重新查看。"));
        const args = ["apply", "--cached", "--whitespace=nowarn"];
        if (group === "staged") args.push("--reverse");
        await this.raw([...args, "-"], {input: hunk.patch});
    }

    async diffSections(row) {
        const layers = [[row.group, row.code]];
        if (row.workingCode) layers.push(["unstaged", row.workingCode]);
        return Promise.all(layers.map(async ([group, code]) => {
            const patch = await this.diff(row.path, group, code);
            return {group, patch, hunks: code === "?" ? [] : patchHunks(patch)};
        }));
    }

    async editSelectionHunk(plan, row, section, index, adapter) {
        await this.verifySelection(plan);
        await this.applyHunk(row.path, section.group, section.patch, index);
        const next = await this.selection(adapter);
        const updated = next.outgoing.find(entry => entry.path === row.path);
        if (next.resolving || next.branch !== plan.branch || next.head !== plan.head ||
            (await this.raw(["diff-tree", "-r", "--name-only", "--no-renames", "-z", plan.index, next.index]))
                .split("\0").some(path => path && path !== row.path)) {
            throw new Error(t("The index changed. Reopen the sync panel to review.", "暂存区已变化，请重新打开同步面板核对。"));
        }
        // Only this row was reviewed again. Keep the original stamps of other files.
        plan.index = next.index;
        const position = plan.outgoing.indexOf(row);
        if (updated) plan.outgoing[position] = updated;
        else plan.outgoing.splice(position, 1);
        return updated;
    }

    async commit(message) {
        await this.raw(["commit", "-m", message]);
        return (await this.raw(["rev-parse", "--verify", "HEAD^{commit}"])).trim();
    }

    async upstream() {
        const branch = (await this.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
        const data = await this.raw(["for-each-ref", "--format=%(upstream:remotename)%00%(upstream:remoteref)", branch]);
        const [remote, ref] = data.trimEnd().split("\0");
        if (!remote || remote === "." || remote.startsWith("-") || !ref?.startsWith("refs/heads/")) {
            throw new Error(t("Set an upstream remote branch before syncing.", "请先给当前 Git 分支设置远端跟踪分支。"));
        }
        return {branch, remote, ref};
    }

    async fetchTip(remote, ref) {
        const fetched = "refs/vault-branch-sync/fetch/" + crypto.randomUUID();
        await this.raw(["fetch", "--no-tags", "--no-write-fetch-head", "--no-recurse-submodules", "--", remote, ref + ":" + fetched]);
        const tip = (await this.raw(["rev-parse", "--verify", fetched + "^{commit}"])).trim();
        await this.raw(["update-ref", "-d", fetched, tip]);
        return tip;
    }

    async contains(ancestor, tip) {
        try { await this.raw(["merge-base", "--is-ancestor", ancestor, tip]); return true; }
        catch (error) { if (error.code === 1) return false; throw error; }
    }

    // Build a remote commit on the received tree at exactly the selected paths.
    // The private index leaves the user's checkout and any local-only commits intact.
    async selectedCommit(tip, head, paths, message) {
        const allowed = new Set(paths.map(vaultPath));
        const records = (await this.raw(["diff-tree", "--no-commit-id", "-r", "--raw", "--no-abbrev", "--no-renames", "-z", tip, head])).split("\0");
        let entries = "";
        for (let i = 0; i + 1 < records.length; i += 2) {
            const path = records[i + 1];
            if (!allowed.has(path)) continue;
            const [, mode, , oid] = records[i].split(" ");
            entries += mode + " " + oid + "\t" + path + "\0";
        }
        if (!entries) return tip;
        const dir = (await this.raw(["rev-parse", "--absolute-git-dir"])).trimEnd();
        const index = dir + "/vault-branch-sync-index-" + crypto.randomUUID();
        try {
            await this.raw(["read-tree", tip], {index});
            await this.raw(["update-index", "-z", "--index-info"], {index, input: entries});
            const tree = (await this.raw(["write-tree"], {index})).trim();
            const changed = (await this.raw(["diff-tree", "--no-commit-id", "-r", "--name-only", "--no-renames", "-z", tip, tree])).split("\0").filter(Boolean);
            if (changed.some(path => !allowed.has(path))) {
                throw new Error(t("This file replaces a directory. Select the affected paths together.", "文件与目录互相替换，请一起勾选受影响的路径。"));
            }
            return (await this.raw(["commit-tree", tree, "-p", tip, "-m", message])).trim();
        } finally {
            await require("fs").promises.rm(index, {force: true});
        }
    }

    async selection(adapter) {
        const status = await this.status();
        const branch = (await this.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
        const head = await this.head(), merging = await this.hasRef("MERGE_HEAD");
        if (merging || status.conflicted.length) return {branch, head, resolving: true, outgoing: [], selected: [],
            externalConflicts: merging ? [] : status.conflicted};
        const index = (await this.raw(["write-tree"])).trim();
        const rows = new Map();
        for (const [group, entries] of [["staged", status.staged], ["unstaged", status.unstaged]]) {
            for (const entry of entries) {
                if (rows.has(entry.path)) {
                    rows.get(entry.path).workingCode = entry.code;
                    continue;
                }
                const {path, code} = entry;
                rows.set(path, {path, group, code, before: code !== "?" && code !== "A", here: code !== "D"});
            }
        }
        const outgoing = [...rows.values()];
        if (adapter.stat) for (const row of outgoing) {
            if (row.group === "unstaged") row.stamp = await stamp(adapter, row.path);
        }
        return {head, branch, index, outgoing, selected: status.staged.map(row => row.path)};
    }

    async verifySelection(plan) {
        const branch = (await this.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
        if (branch !== plan.branch || await this.head() !== plan.head || (await this.raw(["write-tree"])).trim() !== plan.index) {
            throw new Error(t("The selected files or Git index changed. Reopen the sync panel to review.", "所选文件或暂存区发生了变化，请重新打开同步面板核对。"));
        }
    }

    async applySelection(plan, selected, adapter) {
        await this.verifySelection(plan);
        const add = [], remove = [];
        const current = new Map((await this.status()).unstaged.map(row => [row.path, row.code]));
        for (const row of plan.outgoing) {
            if (row.group === "staged" && !selected.has(row.path)) remove.push(row.path);
            if (row.group !== "unstaged" || !selected.has(row.path)) continue;
            if (current.get(row.path) !== row.code || (adapter.stat && row.stamp !== await stamp(adapter, row.path))) {
                throw new Error(t("The selected files changed. Reopen the sync panel to review.", "所选文件已变化，请重新打开同步面板核对。"));
            }
            add.push(row.path);
        }
        await this.setPathsStaged(false, remove);
        await this.setPathsStaged(true, add);
    }

    pull(fastForwardOnly = false) {
        return this.raw(["pull", "--no-rebase", "--no-autostash", "--no-edit", ...(fastForwardOnly ? ["--ff-only"] : [])]);
    }

    push(remote, ref, sha) {
        return this.raw(["push", "--no-follow-tags", "--recurse-submodules=no", remote, sha + ":" + ref]);
    }

    async head() {
        return await this.hasRef("HEAD") ? (await this.raw(["rev-parse", "HEAD"])).trim() : null;
    }

    async noteHistory(path, head, page) {
        const log = await this.raw(["log", "-z", "--format=%H%x00%aI%x00%s", "--skip=" + ((page - 1) * 20), "-n", "20", head, "--", vaultPath(path)]);
        const values = log.split("\0"), rows = [];
        for (let i = 0; i + 2 < values.length; i += 3) rows.push({sha: values[i], date: values[i + 1], message: values[i + 2]});
        return rows;
    }

    async noteRevision(path, sha) {
        const entry = await this.raw(["ls-tree", "-l", "-z", sha, "--", vaultPath(path)]);
        const match = /^(100644|100755) blob ([a-f\d]+)\s+(\d+)\t/.exec(entry);
        if (entry && !match) throw new Error(t("This revision is not a regular file.", "这个版本的路径不是普通文件。"));
        return match ? {sha: match[2], size: Number(match[3])} : null;
    }

    async readBlob(sha) {
        const bytes = await this.raw(["cat-file", "blob", sha], {binary: true, limit: 100 * 1024 * 1024});
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
}
