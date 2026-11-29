import {compareNote} from "./compare.js";
import {mergeResult, prepareMerge} from "./merge.js";
import {t} from "./review.js";

async function stages(git) {
    const output = await git.raw(["ls-files", "--unmerged", "-z"]);
    const paths = new Map();
    for (const record of output.split("\0")) {
        if (!record) continue;
        const match = /^(\d+) ([a-f0-9]+) ([123])\t([\s\S]+)$/.exec(record);
        if (!match) throw new Error(t("Cannot read the conflicting Git index.", "无法读取 Git 冲突文件。"));
        const [, mode, oid, stage, path] = match;
        if (!paths.has(path)) paths.set(path, {});
        paths.get(path)[stage] = {mode, oid};
    }
    return paths;
}

async function fileStamp(disk, path) {
    const stat = await disk.stat(path);
    return stat ? [stat.type, stat.size, stat.mtime, stat.ctime].join("/") : null;
}

// For a stash reapplication Git calls the received version "ours". Always
// label the two sides from the user's point of view, including delete/modify.
export async function resolveGitConflicts(git, disk, drafts, review) {
    const entries = await stages(git);
    if (!entries.size) return true;
    const localStage = drafts ? 3 : 2, remoteStage = drafts ? 2 : 3;
    const changes = [], merges = new Map(), stamps = new Map(), sizes = new Map();
    const size = async oid => {
        if (!oid) return 0;
        if (!sizes.has(oid)) sizes.set(oid, Number(await git.raw(["cat-file", "-s", oid])));
        return sizes.get(oid);
    };
    const immutable = change => ({
        stat: async () => change.here ? {type: "file", size: await size(change.here)} : null,
        readBinary: () => git.readBlob(change.here)
    });
    for (const [path, row] of entries) {
        const change = {path, before: row[1]?.oid, here: row[localStage]?.oid, there: row[remoteStage]?.oid};
        changes.push(change);
        stamps.set(path, await fileStamp(disk, path));
        if (Object.values(row).every(entry => /^100(644|755)$/.test(entry.mode) && entry.oid.length === 40)) {
            const model = await prepareMerge(change, immutable(change), git, await size(change.there));
            if (model) merges.set(path, model);
        }
    }
    const decisions = new Map(), overlaps = changes.filter(change => merges.get(change.path)?.overlaps !== 0);
    for (const change of changes) if (merges.get(change.path)?.overlaps === 0) decisions.set(change.path, {kind: "merge"});
    if (overlaps.length) {
        const response = await review({native: true, requireResolution: true, canSend: !drafts,
            incoming: [], outgoing: [], conflicts: overlaps, merges},
            async change => compareNote(change, immutable(change), git, await size(change.there)));
        if (!response) return false;
        for (const [path, choice] of response.conflicts) decisions.set(path, choice);
    }
    const fresh = await stages(git);
    if (JSON.stringify([...fresh]) !== JSON.stringify([...entries])) throw new Error(t("The Git conflicts changed. Reopen sync.", "Git 冲突已变化，请重新打开同步面板。"));
    for (const change of changes) {
        const {path} = change, choice = decisions.get(path);
        if (!choice || choice === "later") return false;
        if (await fileStamp(disk, path) !== stamps.get(path)) throw new Error(t("Edited during conflict review: ", "处理冲突期间文件被编辑：") + path);
        if (choice.kind === "merge") {
            await disk.write(path, mergeResult(merges.get(path), choice.sides));
        } else {
            const local = choice === "local" || choice === "keep-local";
            if (!local && choice !== "remote") throw new Error("Invalid conflict choice");
            const stage = local ? localStage : remoteStage;
            if (entries.get(path)[stage]) await git.raw(["checkout", stage === 2 ? "--ours" : "--theirs", "--", path]);
            else await git.raw(["rm", "--force", "--", path]);
        }
        if (drafts) await git.unstage(path);
        else if (choice.kind === "merge" || (choice === "remote" ? change.there : change.here)) await git.stage(path);
    }
    return true;
}
