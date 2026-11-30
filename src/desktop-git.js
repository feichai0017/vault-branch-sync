import {t} from "./review.js";
import {blobOid} from "./oid.js";

const pendingPrefix = "vault-branch-sync.pending-push.v1.";

export function pendingSync(app, branch) {
    return app.loadLocalStorage(pendingPrefix + branch);
}

const draftsPrefix = "vault-branch-sync.receive-drafts.v1.";
export const pendingReceive = (app, branch) => app.loadLocalStorage(draftsPrefix + branch);

const stopped = () => t("Sync paused. Resolve the remaining conflicts to continue.", "同步已暂停。处理剩余冲突后可继续。");

// Git's autostash reinstates unselected edits after integrating the remote.
// Include untracked add/add collisions in the three-way merge, and return any
// reinstated index entries to the working tree before they can be committed.
async function receive(app, git, branch, tip, resolve, saveTip, destination) {
    const key = draftsPrefix + branch;
    let journal = app.loadLocalStorage(key);
    const finishDrafts = async () => {
        if (!journal) return true;
        const status = await git.status();
        const paths = new Set(journal.paths);
        const restored = status.staged.filter(entry => paths.has(entry.path)).map(entry => entry.path);
        if (restored.length) await git.setPathsStaged(false, restored);
        if (status.conflicted.length && !await resolve(true)) return false;
        app.saveLocalStorage(key, null);
        journal = null;
        return true;
    };
    if (await git.hasRef("MERGE_HEAD")) {
        if ((await git.status()).conflicted.length && !await resolve(false)) return false;
        await git.raw(["commit", "--no-edit"]);
        await saveTip();
    }
    if (!await finishDrafts()) return false;
    const head = await git.head();
    if (await git.contains(tip, head)) return true;
    const status = await git.status();
    if (status.staged.length || status.conflicted.length) throw new Error(t("The Git index changed during sync. Review it again.", "同步期间暂存区已变化，请重新核对。"));
    const touched = new Set((await git.raw(["diff", "--name-only", "--no-renames", "-z", head, tip])).split("\0"));
    const added = status.unstaged.filter(entry => entry.code === "?" && touched.has(entry.path)).map(entry => entry.path);
    journal = {head, tip, destination, paths: status.unstaged.map(entry => entry.path)};
    app.saveLocalStorage(key, journal);
    // With no incoming change at a draft's path Git can merge directly; an
    // autostash is only needed if a tracked draft or an add/add would collide.
    const park = status.unstaged.some(entry => touched.has(entry.path));
    try {
        if (added.length) await git.setPathsStaged(true, added);
        await git.raw(["merge", "--ff", "--no-edit", "--no-overwrite-ignore", park ? "--autostash" : "--no-autostash", tip]);
    } catch (error) {
        if (!await git.hasRef("MERGE_HEAD")) {
            if (await git.contains(tip, await git.head())) {
                await saveTip();
                return finishDrafts();
            }
            await finishDrafts();
            throw error;
        }
        if (!await resolve(false)) return false;
        await git.raw(["commit", "--no-edit"]);
    }
    await saveTip();
    return finishDrafts();
}

export async function syncStaged(app, git, message, {resolve = async () => false, apply, expected, retry = true, pushEnabled = true} = {}) {
    const {remote, ref, branch} = await git.upstream();
    const key = pendingPrefix + branch;
    let pending = app.loadLocalStorage(key);
    const urls = await git.raw(["remote", "get-url", "--push", "--all", "--", remote]);
    const destination = await blobOid(new TextEncoder().encode(urls.trimEnd()));
    const guard = async () => {
        const current = await git.upstream();
        if (current.branch !== branch || current.remote !== remote || current.ref !== ref ||
            (await git.raw(["remote", "get-url", "--push", "--all", "--", remote])) !== urls) {
            throw new Error(t("The branch or upstream changed. Review your selection.", "分支或上游已改变，请重新核对所选文件。"));
        }
    };
    const initial = await git.head();
    const restoring = pendingReceive(app, branch);
    if (restoring && (restoring.destination !== destination ||
        (restoring.head !== initial && restoring.tip !== initial && !await git.contains(restoring.tip, initial)))) {
        throw new Error(t("The checkout changed during conflict recovery. Check your local drafts and branch before retrying.", "恢复冲突期间工作区已变化，请核对本机草稿及当前分支后重试。"));
    }
    if (pending) {
        const targetMatches = pending.remote === remote && pending.ref === ref && pending.destination === destination;
        const parents = (await git.raw(["show", "-s", "--format=%T %P", initial])).trim().split(" ");
        const checkpoint = pending.plannedTree && parents.length === 2 && parents[0] === pending.plannedTree && parents[1] === pending.sha;
        const integrated = restoring && restoring.head === pending.sha &&
            (restoring.tip === initial || (parents.length === 3 && parents[1] === pending.sha && parents[2] === restoring.tip));
        if (!targetMatches || (pending.sha !== initial && !checkpoint && !integrated)) {
            app.saveLocalStorage(key, null);
            throw new Error(t("The branch or upstream changed. Check the local commits before retrying.", "分支或上游已改变，请核对本地提交后重试。"));
        }
        if (checkpoint || integrated) {
            pending = {...pending, sha: initial}; delete pending.plannedTree;
            app.saveLocalStorage(key, pending);
        } else if (pending.plannedTree) {
            // The interrupted commit never landed. The index can be reviewed again.
            pending = pending.previous || null;
            app.saveLocalStorage(key, pending);
        }
    }
    let tip = await git.fetchTip(remote, ref);
    await guard();
    if (await git.head() !== initial) throw new Error(t("The local branch changed during fetch.", "接收期间本地分支已变化，请重新同步。"));
    const merging = await git.hasRef("MERGE_HEAD");
    if (!merging && !restoring && (await git.status()).conflicted.length) {
        throw new Error(t("Open the sync panel to review the files affected by the existing Git operation.", "请打开同步面板，核对已有 Git 操作造成冲突的文件。"));
    }
    if (apply && !merging && !restoring) await apply();
    const staged = merging || restoring ? [] : (await git.status()).staged;
    if (expected && !merging && !restoring && (staged.length !== expected.size || staged.some(entry => !expected.has(entry.path)))) {
        throw new Error(t("The index no longer matches your selection. Reopen Sync.", "暂存区与刚勾选的文件不同，请重新打开同步面板。"));
    }
    const selected = staged.length > 0;
    let paths = pending?.paths;
    // A 1.5 retry marker stored only the selected commit. Recover its exact
    // path set before combining it with any newly checked files.
    let previousPaths = pending?.approved;
    if (pending && !previousPaths) {
        previousPaths = (await git.raw(["diff-tree", "--root", "-r", "-m", "--first-parent", "--no-commit-id", "--name-only", "--no-renames", "-z", pending.sha])).split("\0").filter(Boolean);
        if (await git.hasRef(pending.sha + "^1") && !await git.contains(pending.sha + "^1", tip)) paths = previousPaths;
    }
    const approved = [...new Set([...(previousPaths || []), ...staged.map(entry => entry.path)])];
    const publish = selected || Boolean(retry && pending);
    if (publish && !pushEnabled) throw new Error(t("Pushing is disabled in Vault Branch Sync settings.", "Vault Branch Sync 设置已禁用推送。"));
    const saveTip = async () => {
        if (pending || publish) {
            pending = {remote, ref, sha: await git.head(), destination, approved, ...(paths ? {paths} : {})};
            app.saveLocalStorage(key, pending);
        }
    };
    if (selected) {
        if (pending && !retry) throw new Error(t("Include the pending sync commit before sending new files.", "请一并勾选上次待同步的提交，再上传新文件。"));
        if (paths || (!pending && !await git.contains(initial, tip))) {
            paths = [...new Set([...(paths || []), ...staged.map(entry => entry.path)])];
        }
        const tree = (await git.raw(["write-tree"])).trim();
        app.saveLocalStorage(key, {remote, ref, destination, approved, paths, sha: initial, plannedTree: tree, previous: pending});
        let sha;
        try { sha = await git.commit(message); }
        catch (error) {
            if (await git.head() === initial) app.saveLocalStorage(key, pending || null);
            throw error;
        }
        const result = (await git.raw(["show", "-s", "--format=%T %P", sha])).trim();
        if (result !== tree + " " + initial) {
            app.saveLocalStorage(key, pending || null);
            throw new Error(t("The local commit differs from the reviewed index. Check the commit before retrying.", "本地提交与所选版本不同，请核对该提交后重试。"));
        }
        await saveTip();
    }
    for (let attempt = 0; attempt < 2; attempt++) {
        if (!await receive(app, git, branch, tip, resolve, saveTip, destination)) return stopped();
        await guard();
        if (!publish) return t("Received updates. No files uploaded.", "已接收更新，上传 0 项。");
        const sha = await git.head();
        if (!pending || pending.sha !== sha) throw new Error(t("The local commit changed. Check the commit before retrying.", "本地提交已改变，请核对该提交后重试。"));
        let upload = sha;
        if (!paths && approved.length) {
            const entries = (await git.raw(["diff", "--name-only", "--no-renames", "-z", tip, sha])).split("\0").filter(Boolean);
            const checked = new Set(approved);
            if (entries.some(path => !checked.has(path))) paths = approved;
        }
        if (paths) {
            upload = await git.selectedCommit(tip, sha, paths, message);
            // The local tree already includes the received tip and every projected
            // file. Link its history without publishing other local commits.
            if (upload !== tip && !await git.contains(upload, sha)) {
                await guard();
                if (await git.head() !== sha) throw new Error(t("The checkout changed during sync.", "同步期间工作区已变化。"));
                await git.raw(["merge", "--no-edit", "--no-autostash", "-s", "ours", upload]);
                await saveTip();
            }
        }
        await guard();
        try {
            if (upload !== tip) await git.push(remote, ref, upload);
        } catch (error) {
            if (!attempt && /non-fast-forward|fetch first|\[rejected\]/i.test(error.message)) {
                tip = await git.fetchTip(remote, ref);
                await guard();
                continue;
            }
            throw new Error(t("Local commit ", "本地提交 ") + sha.slice(0, 7) +
                t(" was kept. Reopen Sync to retry. ", " 已保留。重新打开同步面板可重试。") + error.message);
        }
        app.saveLocalStorage(key, null);
        return t("Pushed ", "已推送 ") + upload.slice(0, 7) + " → " + remote + "/" + ref.slice("refs/heads/".length);
    }
}

export async function pushCurrent(app, git) {
    if ((await git.status()).conflicted.length || await git.hasRef("MERGE_HEAD")) {
        throw new Error(t("Finish the merge commit before pushing.", "请先完成合并提交，再推送。"));
    }
    const {branch, remote, ref} = await git.upstream();
    const sha = (await git.raw(["rev-parse", "--verify", branch])).trim();
    await git.push(remote, ref, sha);
    app.saveLocalStorage(pendingPrefix + branch, null);
    return t("Pushed ", "已推送 ") + sha.slice(0, 7) + " → " + remote + "/" + ref.slice("refs/heads/".length);
}
