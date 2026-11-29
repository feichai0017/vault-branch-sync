import {t} from "./review.js";
import {blobOid} from "./oid.js";

const pendingPrefix = "vault-branch-sync.pending-push.v1.";

export function hasPendingPush(app, branch) {
    return Boolean(branch && app.loadLocalStorage(pendingPrefix + branch));
}

// Persist the exact commit and upstream so a failed push can be retried after restart.
export async function syncStaged(app, git, message) {
    const changes = await git.status();
    if (changes.conflicted.length) throw new Error(t("Resolve the conflicts in the sync panel first.", "请先在同步面板解决合并冲突。"));
    const branch = (await git.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
    const key = pendingPrefix + branch, pending = app.loadLocalStorage(key);
    const staged = changes.staged.length > 0 || await git.hasRef("MERGE_HEAD");
    if (!staged && !pending) return t("Nothing staged. Select files or choose Stage all in the sync panel.", "暂存区为空。请勾选文件或点「全部暂存」，然后上传所选。");

    const upstream = await git.upstream();
    if (upstream.branch !== branch) throw new Error(t("The active branch changed. Review it again.", "当前分支已切换，请重新核对。"));
    const {remote, ref} = upstream;
    const urls = await git.raw(["remote", "get-url", "--push", "--all", "--", remote]);
    const destination = await blobOid(new TextEncoder().encode(urls.trimEnd()));
    let sha;
    if (staged) {
        sha = await git.commit(message);
        app.saveLocalStorage(key, {remote, ref, sha, destination});
    } else sha = pending.sha;
    const tip = (await git.raw(["rev-parse", "--verify", branch])).trim();
    if (tip !== sha || (!staged && (pending.remote !== remote || pending.ref !== ref || pending.destination !== destination))) {
        app.saveLocalStorage(key, null);
        throw new Error(t("The branch or its upstream changed. Review your commits, then choose More Git actions → Push local commits.", "分支或上游已改变。请核对本地提交，再点「更多 Git 操作 → 推送已有提交」。"));
    }
    try {
        await git.push(remote, ref, sha);
    } catch (error) {
        const divergence = /non-fast-forward|fetch first|\[rejected\]/i.test(error.message);
        throw new Error(t("Local commit ", "本地提交 ") + sha.slice(0, 7) + (divergence
            ? t(" was kept. Another device pushed first. Choose Receive updates. After an automatic merge, choose More Git actions → Push local commits. For conflicts, resolve and upload the merge.", " 已保留。另一台设备已推送，请点「接收更新」。自动合并后点「更多 Git 操作 → 推送已有提交」。如有冲突，请解决后上传合并结果。")
            : t(" was kept. Check Git access and the network, then retry the push in the sync panel.", " 已保留。请检查网络与 Git 连接，再点「重试推送」。")));
    }
    app.saveLocalStorage(key, null);
    return t("Pushed ", "已推送 ") + sha.slice(0, 7) + " → " + remote + "/" + ref.slice("refs/heads/".length);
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
