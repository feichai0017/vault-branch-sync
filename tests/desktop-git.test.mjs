import test from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {access, mkdtemp, mkdir, readFile, rename, rm, stat, writeFile} from "node:fs/promises";
import {webcrypto} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import {promisify} from "node:util";
import {runInNewContext} from "node:vm";
import {build} from "esbuild";

const bundle = await build({entryPoints: ["src/plugin.js"], bundle: true, write: false, format: "cjs", external: ["obsidian", "child_process", "fs"]});
const exec = promisify(execFile);
const nodeRequire = createRequire(import.meta.url);

async function device(folder, {mobile = false, storage = new Map(), legacy} = {}) {
    const notices = [], module = {exports: {}};
    const obsidian = {
        Platform: {isMobile: mobile}, Plugin: class {}, Modal: class {}, ItemView: class {}, PluginSettingTab: class {},
        getLanguage: () => "en", moment: () => ({format: () => "2026-11-29"}),
        Notice: class { constructor(message) { notices.push(message); } }
    };
    const require = name => {
        if (name === "obsidian") return obsidian;
        assert.equal(mobile, false, "A mobile device must never load Node modules");
        assert.ok(["child_process", "fs"].includes(name));
        return nodeRequire(name);
    };
    runInNewContext(bundle.outputFiles[0].text, {module, require, TextEncoder, TextDecoder, process, crypto: webcrypto});
    const plugin = new module.exports.default();
    plugin.active = true;
    plugin.app = {
        loadLocalStorage: key => storage.get(key), saveLocalStorage: (key, value) => storage.set(key, value),
        vault: {configDir: ".obsidian", adapter: {
            exists: async path => {
                if (legacy && path.endsWith("obsidian-git/data.json")) return true;
                if (!folder) return false;
                try { await access(join(folder, path)); return true; } catch { return false; }
            },
            stat: async path => {
                try { const file = await stat(join(folder, path)); return {type: file.isDirectory() ? "folder" : "file", size: file.size, mtime: file.mtimeMs, ctime: file.ctimeMs}; }
                catch (error) { if (error.code !== "ENOENT") throw error; return null; }
            },
            write: (path, text) => writeFile(join(folder, path), text),
            read: async () => JSON.stringify(legacy), getBasePath: () => folder
        }},
        workspace: {getLeavesOfType: () => [], getActiveViewOfType: () => null}
    };
    if (!mobile) await plugin.prepareDesktop();
    return {plugin, notices, storage};
}

async function checkout(t) {
    const root = await mkdtemp(join(tmpdir(), "standalone-vault-"));
    t.after(() => rm(root, {recursive: true, force: true}));
    const folder = join(root, "notes"), upstream = join(root, "remote.git");
    await mkdir(folder);
    const git = async (...args) => (await exec("git", ["-C", folder, ...args])).stdout;
    const file = (name, body) => writeFile(join(folder, name), body);
    await git("init", "--bare", "-b", "main", upstream);
    await git("init", "-b", "main");
    await git("config", "user.name", "Notes Test");
    await git("config", "user.email", "notes@example.invalid");
    await git("config", "commit.gpgsign", "false");
    await file("Paper.md", "base\n");
    await git("add", "--", "Paper.md");
    await git("commit", "-m", "Base");
    await git("remote", "add", "origin", upstream);
    await git("push", "-u", "origin", "main:refs/heads/reading/main");
    const remote = (...args) => git("--git-dir=" + upstream, ...args);
    const session = await device(folder);
    return {...session, folder, upstream, git, remote, file, repo: await session.plugin.desktop()};
}

test("restoring an old workspace removes just the retired Git tab and every daily shortcut uses one panel", async () => {
    const {plugin} = await device(null);
    const old = "vault-branch-sync-changes", commands = new Map(), views = new Map(), ribbon = [];
    const leaves = new Set([old, "calendar", "markdown", "outline"]);
    const workspace = plugin.app.workspace;
    let ready, uri;
    Object.assign(workspace, {
        containerEl: {ownerDocument: {defaultView: {clearTimeout() {}}}},
        onLayoutReady: callback => {ready = callback;},
        detachLeavesOfType: type => leaves.delete(type),
        on() {}, getActiveFile: () => ({path: "Paper.md"})
    });
    Object.assign(plugin, {
        registerView: (type, factory) => views.set(type, factory),
        addCommand: cmd => commands.set(cmd.id, cmd), addStatusBarItem: () => null, addSettingTab() {},
        registerEvent() {}, registerDomEvent() {}, addRibbonIcon: (_icon, _name, callback) => {ribbon.push(callback);},
        registerObsidianProtocolHandler: (_id, callback) => {uri = callback;}
    });
    await plugin.onload();
    ready();
    assert.deepEqual([...leaves], ["calendar", "markdown", "outline"]);
    assert.equal(commands.has("git-workspace"), false);
    assert.equal(ribbon.length, 1);
    const opened = [];
    plugin.usesDesktopGit = () => true;
    plugin.openChanges = path => opened.push(path);
    ribbon[0](); uri(); commands.get("open-changes").callback(); commands.get("git-diff").checkCallback(false);
    assert.deepEqual(opened, [undefined, undefined, undefined, "Paper.md"]);
    // A named workspace can also restore a pre-upgrade layout later.
    const retired = views.get(old)({});
    let type = old, removed = 0, deferred;
    Object.assign(retired, {app: {workspace: {onLayoutReady: fn => fn()}},
        containerEl: {ownerDocument: {defaultView: {setTimeout: fn => {deferred = fn;}}}},
        leaf: {getViewState: () => ({type}), detach: () => removed++}});
    await retired.onOpen(); deferred(); assert.equal(removed, 1);
    await retired.onOpen(); type = "markdown"; deferred(); assert.equal(removed, 1);
});

test("one plugin commits exactly the real index to the tracked branch and leaves later edits and other refs alone", async t => {
    const {plugin, git, remote, file, notices} = await checkout(t);
    await file("Paper.md", "selected\n");
    await plugin.perform("stage", "Paper.md");
    await file("Paper.md", "selected\nstill writing\n");
    await file("草稿.md", "private");
    await git("branch", "other");
    await git("config", "remote.origin.push", "refs/heads/other:refs/heads/other");
    await plugin.run(true);
    assert.match(notices.at(-1), /Pushed .*origin\/reading\/main/);
    assert.equal(await remote("show", "reading/main:Paper.md"), "selected\n");
    assert.equal((await remote("ls-tree", "--name-only", "reading/main")).trim(), "Paper.md");
    assert.match(await git("diff", "--", "Paper.md"), /\+still writing/);
    assert.equal(await remote("for-each-ref", "refs/heads/other"), "");
    await plugin.run(true);
    assert.match(notices.at(-1), /Received updates. No files uploaded/);
});

test("empty-index retry after restart pushes the saved commit to the same destination only", async t => {
    const {plugin, folder, storage, upstream, git, remote, file, notices} = await checkout(t);
    await file("Paper.md", "selected");
    await plugin.perform("stage", "Paper.md");
    const restorePush = (await plugin.desktop()).push;
    (await plugin.desktop()).push = async () => { throw new Error("temporarily offline while pushing"); };
    try { await plugin.run(true); } finally { (await plugin.desktop()).push = restorePush; }
    const sha = (await git("rev-parse", "HEAD")).trim();
    assert.match(notices.at(-1), /Local commit .* was kept/);
    assert.notEqual((await remote("rev-parse", "reading/main")).trim(), sha);
    await file("Paper.md", "unstaged revision");
    const reopened = await device(folder, {storage});
    await reopened.plugin.run(true);
    assert.match(reopened.notices.at(-1), /Pushed/);
    assert.equal((await git("rev-parse", "HEAD")).trim(), sha);
    assert.equal((await remote("rev-parse", "reading/main")).trim(), sha);
    assert.equal(await remote("show", "reading/main:Paper.md"), "selected");

    await git("add", "Paper.md");
    (await plugin.desktop()).push = async () => { throw new Error("temporarily offline while pushing"); };
    try { await plugin.run(true); } finally { (await plugin.desktop()).push = restorePush; }
    const other = upstream + ".other";
    await git("clone", "--bare", upstream, other);
    await git("remote", "set-url", "--push", "origin", other);
    await plugin.run(true);
    assert.match(notices.at(-1), /upstream changed/);
    assert.equal((await git("--git-dir=" + other, "rev-parse", "reading/main")).trim(), sha);
});

test("empty staging and a failed commit never publish unrelated local commits", async t => {
    const {plugin, git, remote, file, notices, repo} = await checkout(t);
    const base = await repo.head();
    await file("Paper.md", "local only");
    await git("commit", "-am", "Local");
    await plugin.run(true);
    assert.match(notices.at(-1), /Received updates. No files uploaded/);
    await file("Paper.md", "candidate");
    await plugin.perform("stage", "Paper.md");
    repo.commit = async () => {throw new Error("commit hook failed");};
    await plugin.run(true);
    assert.match(notices.at(-1), /commit hook failed/);
    assert.equal((await remote("rev-parse", "reading/main")).trim(), base);
});

test("overlapping phone and desktop edits can be resolved and pushed entirely in the built-in workflow", async t => {
    const {plugin, git, remote, file, notices, repo} = await checkout(t);
    await git("checkout", "-b", "phone");
    await file("Paper.md", "phone revision\n");
    await git("commit", "-am", "Phone");
    await git("push", "origin", "phone:refs/heads/reading/main");
    await git("checkout", "main");
    await file("Paper.md", "Mac revision\n");
    await plugin.perform("stage", "Paper.md");
    let dialogs = 0;
    plugin.showReview = async plan => {
        dialogs++;
        assert.equal(plan.conflicts[0].path, "Paper.md");
        assert.equal(await remote("show", "reading/main:Paper.md"), "phone revision\n");
        return null;
    };
    await plugin.run(true);
    assert.match(notices.at(-1), /Sync paused/);
    assert.deepEqual(Array.from((await repo.status()).conflicted, x => x.path), ["Paper.md"]);
    plugin.showReview = async plan => {
        dialogs++;
        assert.equal(plan.merges.get("Paper.md").overlaps, 1);
        return {conflicts: new Map([["Paper.md", {kind: "merge", sides: ["local"]}]])};
    };
    await plugin.run(true);
    assert.equal(dialogs, 2);
    assert.equal(await remote("show", "reading/main:Paper.md"), "Mac revision\n");
    assert.equal((await git("show", "-s", "--format=%P")).trim().split(" ").length, 2);
});

test("preview, hunk stage and reverse work on literal names; a stale diff cannot stage a newer revision", async t => {
    const {plugin, repo, git, file} = await checkout(t);
    const path = ":(glob)中文 [draft].md";
    const base = Array.from({length: 30}, (_, i) => "line " + i).join("\n") + "\n";
    await file(path, base);
    const newRow = (await repo.status()).unstaged.find(row => row.code === "?");
    assert.equal(newRow.path, path);
    assert.match(await repo.diff(path, "unstaged", "?"), /\+line 20/);
    await plugin.perform("stage", path);
    await plugin.perform("commit");
    await file(path, base.replace("line 1\n", "first edit\n").replace("line 28", "last edit"));
    const patch = await repo.diff(path, "unstaged");
    assert.equal(patch.match(/^@@ /gm).length, 2);
    await plugin.perform("hunk", path, "unstaged", patch, 0);
    assert.match(await git("show", ":" + path), /first edit/);
    assert.doesNotMatch(await git("show", ":" + path), /last edit/);
    await assert.rejects(repo.applyHunk(path, "unstaged", patch, 1), /diff changed/);
    const staged = await repo.diff(path, "staged");
    await plugin.perform("hunk", path, "staged", staged, 0);
    assert.equal(await git("show", ":" + path), base);
    await plugin.perform("stage", path);
    await plugin.perform("unstage", path);
    assert.equal(await git("show", ":" + path), base);
    await assert.rejects(async () => repo.stage("../outside.md"), /Invalid vault path/);
});

test("local note history reads an immutable revision offline without a GitHub token", async t => {
    const {repo, file, plugin} = await checkout(t);
    const head = await repo.head();
    const rows = await repo.noteHistory("Paper.md", head, 1);
    assert.equal(rows[0].sha, head);
    assert.equal(rows[0].message, "Base");
    assert.equal((await repo.noteHistory("Paper.md", head, 2)).length, 0);
    await file("Paper.md", "next");
    await plugin.perform("stage", "Paper.md");
    await plugin.perform("commit");
    const first = await repo.noteRevision("Paper.md", head);
    assert.equal(first.size, 5);
    assert.equal(new TextDecoder().decode(await repo.readBlob(first.sha)), "base\n");
    assert.equal(await repo.noteRevision("absent.md", head), null);
});

test("only the explicit whole-checkout command includes all working files", async t => {
    const {plugin, file, remote} = await checkout(t);
    await file("Paper.md", "one");
    await file("Two.md", "two");
    await plugin.perform("all");
    assert.equal(await remote("show", "reading/main:Two.md"), "two");
    assert.equal(await remote("show", "reading/main:Paper.md"), "one");
});

test("overlapping sync clicks create just one commit and push", async t => {
    const {plugin, file, remote, git, repo} = await checkout(t);
    await file("Paper.md", "one");
    await plugin.perform("stage", "Paper.md");
    let count = 0;
    const push = repo.push.bind(repo);
    repo.push = (...args) => {count++; return push(...args);};
    await Promise.all([plugin.run(true), plugin.run(true)]);
    assert.equal(count, 1);
    assert.equal((await git("rev-list", "--count", "HEAD")).trim(), "2");
    assert.equal(await remote("show", "reading/main:Paper.md"), "one");
});

test("mobile and existing API users keep their connections and never ask for a local repository", async t => {
    const {folder} = await checkout(t);
    for (const mobile of [true, false]) {
        const storage = new Map([["vault-branch-sync.connection.v1", {repository: "me/vault"}]]);
        const {plugin} = await device(folder, {mobile, storage});
        assert.equal(plugin.usesDesktopGit(), false);
        assert.equal(plugin.connection().repository, "me/vault");
    }
    const {plugin} = await device(folder, {mobile: true, storage: new Map([["vault-branch-sync.desktop-git", true]])});
    await plugin.run(false, true);
    assert.equal(plugin.usesDesktopGit(), false);
});

test("a 1.4 desktop installation imports its local settings once and works after Git plugin removal", async t => {
    const {folder, file, git} = await checkout(t);
    const storage = new Map([["vault-branch-sync.desktop-git", true]]);
    const {plugin, notices} = await device(folder, {storage, legacy: {autoPullOnBoot: true, commitMessage: "Notes {{date}}", disablePush: true}});
    assert.equal(plugin.usesDesktopGit(), true);
    assert.equal(plugin.gitPrefs.pullOnOpen, true);
    await file("Paper.md", "changed");
    await plugin.perform("stage", "Paper.md");
    await plugin.run(true);
    assert.match(notices.at(-1), /Pushing is disabled/);
    const reopened = await device(folder, {storage});
    reopened.plugin.setGitPref("disablePush", false);
    await reopened.plugin.run(true);
    assert.equal((await git("log", "-1", "--format=%s")).trim(), "Notes 2026-11-29");
});

test("startup pull fast-forwards a clean checkout and skips in-progress edits", async t => {
    const {plugin, git, file, folder} = await checkout(t);
    await git("checkout", "-b", "phone");
    await file("Phone.md", "from phone\n");
    await git("add", "Phone.md"); await git("commit", "-m", "phone");
    await git("push", "origin", "phone:refs/heads/reading/main");
    await git("checkout", "main");
    await file("Paper.md", "still editing\n");
    await plugin.perform("startup");
    await assert.rejects(access(join(folder, "Phone.md")));
    assert.equal(await readFile(join(folder, "Paper.md"), "utf8"), "still editing\n");
    await file("Paper.md", "base\n");
    await plugin.perform("startup");
    assert.equal(await readFile(join(folder, "Phone.md"), "utf8"), "from phone\n");
});

test("Stage all and Unstage all use only the real index, handle deletion and literal names, and preserve working files", async t => {
    const {plugin, repo, git, remote, file, folder} = await checkout(t);
    const name = "-草稿 [2026]\nA.md";
    await rm(join(folder, "Paper.md"));
    await file(name, "offline draft\n");
    await file(":(glob)*.md", "literal name");
    const before = (await repo.status()).unstaged;
    assert.equal(before.length, 3);
    const head = await repo.head();
    await plugin.perform("stage-all", before);
    let status = await repo.status();
    assert.equal(status.unstaged.length, 0);
    assert.equal(status.staged.length, 3);
    assert.equal(await repo.head(), head);
    assert.equal((await remote("rev-parse", "reading/main")).trim(), head);
    await file(name, "edited after staging\n");
    await plugin.perform("unstage-all", status.staged);
    status = await repo.status();
    assert.equal(status.staged.length, 0);
    assert.equal(status.unstaged.length, 3);
    assert.equal(await readFile(join(folder, name), "utf8"), "edited after staging\n");
    await assert.rejects(access(join(folder, "Paper.md")));
    assert.equal((await git("rev-parse", "HEAD")).trim(), head);
});

test("a changed list cannot stage a newly appeared draft or an unreviewed deletion", async t => {
    const {repo, file, folder} = await checkout(t);
    await file("Paper.md", "first change");
    const before = (await repo.status()).unstaged;
    await file("New.md", "private");
    await assert.rejects(repo.setAllStaged(true, before), /file list changed/);
    assert.equal((await repo.status()).staged.length, 0);
    const updated = (await repo.status()).unstaged;
    await rm(join(folder, "Paper.md"));
    await assert.rejects(repo.setAllStaged(true, updated), /file list changed/);
    assert.equal((await repo.status()).staged.length, 0);
    await repo.setAllStaged(true, []);
    assert.equal((await repo.status()).staged.length, 0);
});

test("bulk staging leaves an unresolved merge for individual review", async t => {
    const {plugin, repo, git, file} = await checkout(t);
    await git("checkout", "-b", "other");
    await file("Paper.md", "their side");
    await git("commit", "-am", "Other");
    await git("checkout", "main");
    await file("Paper.md", "our side");
    await git("commit", "-am", "Local");
    await assert.rejects(git("merge", "other"));
    await file("Side.md", "unrelated");
    const before = await repo.status();
    assert.equal(before.conflicted.length, 1);
    await plugin.perform("stage-all", before.unstaged);
    const after = await repo.status();
    assert.equal(after.conflicted[0].path, "Paper.md");
    assert.equal(after.staged[0].path, "Side.md");
});

test("unstage all on an unborn branch leaves new notes on disk", async t => {
    const {repo, git, file, folder} = await checkout(t);
    await git("switch", "--orphan", "new-vault");
    await file("First.md", "original");
    await repo.setAllStaged(true, (await repo.status()).unstaged);
    await file("First.md", "continued writing");
    await repo.setAllStaged(false, (await repo.status()).staged);
    assert.equal((await repo.status()).staged.length, 0);
    assert.equal((await repo.status()).unstaged[0].code, "?");
    assert.equal(await readFile(join(folder, "First.md"), "utf8"), "continued writing");
});

async function phoneEdit({folder, upstream}, files) {
    const phone = await mkdtemp(join(folder, "..", "phone-"));
    await exec("git", ["clone", "--quiet", "--branch", "reading/main", upstream, phone]);
    for (const [path, body] of Object.entries(files)) {
        if (body === null) await rm(join(phone, path));
        else await writeFile(join(phone, path), body);
    }
    const cmd = (...args) => exec("git", ["-C", phone, ...args]);
    await cmd("add", "-A");
    await cmd("-c", "user.name=Phone", "-c", "user.email=phone@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "Phone edit");
    await cmd("push", "--quiet");
}

test("the Mac panel receives first, merges a selected note and leaves an unchecked draft local in one click", async t => {
    const c = await checkout(t);
    const {plugin, file, remote, folder, repo} = c;
    const base = "first\n\nsecond\n\nthird\n";
    await file("Paper.md", base); await plugin.perform("stage", "Paper.md"); await plugin.run(true);
    await phoneEdit(c, {"Paper.md": base.replace("first", "phone"), "Incoming.md": "on phone"});
    await file("Paper.md", base.replace("third", "Mac")); await file("Private.md", "off the remote");
    let panels = 0;
    plugin.showReview = async plan => {
        panels++; assert.equal(plan.selection, true);
        assert.deepEqual(Array.from(plan.outgoing, row => row.path).sort(), ["Paper.md", "Private.md"]);
        return {selected: new Set(["Paper.md"]), retry: false};
    };
    const events = [];
    for (const method of ["fetchTip", "commit", "push"]) {
        const original = repo[method].bind(repo);
        repo[method] = async (...args) => { events.push(method); return original(...args); };
    }
    await plugin.openChanges();
    assert.equal(panels, 1);
    assert.deepEqual(events, ["fetchTip", "commit", "push"]);
    assert.equal(await readFile(join(folder, "Incoming.md"), "utf8"), "on phone");
    assert.equal(await remote("show", "reading/main:Paper.md"), "phone\n\nsecond\n\nMac\n");
    await assert.rejects(remote("show", "reading/main:Private.md"));
    assert.equal(await readFile(join(folder, "Private.md"), "utf8"), "off the remote");
});

test("inline hunk selection sends exactly the reviewed hunk without leaving the file panel", async t => {
    const {plugin, file, git, remote, repo} = await checkout(t);
    const original = Array.from({length: 28}, (_, i) => "line " + i).join("\n") + "\n";
    await file("Paper.md", original);
    await git("commit", "-am", "Set up paragraphs"); await git("push", "origin", "HEAD:refs/heads/reading/main");
    await file("Paper.md", original.replace("line 1\n", "selected\n").replace("line 24\n", "private paragraph\n"));
    await file("draft.md", "private file");
    plugin.showReview = async plan => {
        assert.equal(plan.focusPath, "Paper.md");
        let row = plan.outgoing.find(item => item.path === "Paper.md");
        const [section] = await plan.diff(row);
        assert.equal(section.hunks.length, 2);
        row = await plan.editHunk(row, section, 0);
        const layers = await plan.diff(row);
        assert.deepEqual(Array.from(layers, layer => layer.group), ["staged", "unstaged"]);
        assert.match(layers[0].patch, /\+selected/);
        assert.match(layers[1].patch, /\+private paragraph/);
        return {selected: new Set([row.path])};
    };
    await plugin.openChanges("Paper.md");
    assert.equal(await remote("show", "reading/main:Paper.md"), original.replace("line 1\n", "selected\n"));
    assert.match(await repo.diff("Paper.md", "unstaged"), /\+private paragraph/);
    await assert.rejects(remote("show", "reading/main:draft.md"));
});

test("inline hunk staging rejects an index modified in another program after opening the panel", async t => {
    const {plugin, repo, file} = await checkout(t);
    await file("Paper.md", "edited"); await file("draft.md", "independent");
    const adapter = plugin.app.vault.adapter;
    const plan = await repo.selection(adapter);
    const row = plan.outgoing.find(item => item.path === "Paper.md");
    const [section] = await repo.diffSections(row);
    await repo.stage("draft.md");
    await assert.rejects(repo.editSelectionHunk(plan, row, section, 0, adapter), /index changed/);
    assert.deepEqual(Array.from((await repo.status()).staged, item => item.path), ["draft.md"]);
});

test("commit locally in the shared panel honors the checkboxes, and an explicit push sends that commit", async t => {
    const {plugin, repo, file, remote, git} = await checkout(t);
    await file("Paper.md", "checked"); await file("draft.md", "unchecked"); await repo.stage("draft.md");
    plugin.showReview = async () => ({action: "commit", selected: new Set(["Paper.md"])});
    await plugin.openChanges();
    assert.equal(await git("show", "HEAD:Paper.md"), "checked");
    await assert.rejects(git("show", "HEAD:draft.md"));
    assert.equal(await remote("show", "reading/main:Paper.md"), "base\n");
    plugin.showReview = async () => ({action: "push", selected: new Set()});
    await plugin.openChanges();
    assert.equal(await remote("show", "reading/main:Paper.md"), "checked");
    await assert.rejects(remote("show", "reading/main:draft.md"));
});

test("receiving an overlapping unchecked draft pauses before any push, then restores it as unstaged", async t => {
    const c = await checkout(t);
    const {plugin, file, remote, folder, repo, notices} = c;
    await file("Second.md", "old second"); await file("Third.md", "old third");
    await plugin.perform("stage-all", (await repo.status()).unstaged); await plugin.run(true);
    await phoneEdit(c, {"Paper.md": "phone version", "Second.md": "phone second"});
    await file("Paper.md", "private local version"); await file("Third.md", "private third");
    await file("Selected.md", "selected");
    plugin.showReview = async plan => plan.selection ? {selected: new Set(["Selected.md"])} : null;
    await plugin.openChanges();
    assert.match(notices.at(-1), /Sync paused/);
    await assert.rejects(remote("show", "reading/main:Selected.md"));
    assert.equal(await remote("show", "reading/main:Paper.md"), "phone version");
    plugin.showReview = async plan => {
        if (plan.selection) return {selected: new Set(), retry: true};
        assert.equal(plan.canSend, false);
        return {conflicts: new Map([["Paper.md", "local"]])};
    };
    await plugin.openChanges();
    assert.match(notices.at(-1), /Pushed/);
    assert.equal(await remote("show", "reading/main:Selected.md"), "selected");
    assert.equal(await remote("show", "reading/main:Paper.md"), "phone version");
    assert.equal(await remote("show", "reading/main:Third.md"), "old third");
    assert.equal(await readFile(join(folder, "Paper.md"), "utf8"), "private local version");
    assert.equal(await readFile(join(folder, "Third.md"), "utf8"), "private third");
    assert.equal((await repo.status()).staged.length, 0);
});

test("a new untracked name colliding with a remote file is resolved as a local draft without publishing it", async t => {
    const c = await checkout(t);
    const {plugin, file, remote, folder, repo, notices} = c;
    await phoneEdit(c, {"New.md": "from phone"});
    await file("New.md", "my draft");
    plugin.showReview = async plan => plan.selection ? {selected: new Set()} : {conflicts: new Map([["New.md", "local"]])};
    await plugin.openChanges();
    assert.match(notices.at(-1), /No files uploaded/);
    assert.equal(await remote("show", "reading/main:New.md"), "from phone");
    assert.equal(await readFile(join(folder, "New.md"), "utf8"), "my draft");
    assert.equal((await repo.status()).staged.length, 0);
    assert.deepEqual(Array.from((await repo.status()).unstaged, entry => entry.path), ["New.md"]);
});

test("if a phone pushes during the Mac upload the same click receives again and retries the chosen commit", async t => {
    const c = await checkout(t);
    const {plugin, file, repo, remote, folder} = c;
    await file("Paper.md", "Mac"); await plugin.perform("stage", "Paper.md");
    let pushes = 0;
    const push = repo.push.bind(repo);
    repo.push = async (...args) => {
        if (++pushes === 1) await phoneEdit(c, {"Phone.md": "during push"});
        return push(...args);
    };
    await plugin.run(true);
    assert.equal(pushes, 2);
    assert.equal(await readFile(join(folder, "Phone.md"), "utf8"), "during push");
    assert.equal(await remote("show", "reading/main:Paper.md"), "Mac");
});

test("fetch failure preserves the Git index and never creates a new local commit", async t => {
    const {plugin, git, file, repo, upstream} = await checkout(t);
    await file("Paper.md", "approved"); await plugin.perform("stage", "Paper.md");
    const head = await repo.head();
    await rename(upstream, upstream + ".offline");
    try { await plugin.run(true); } finally { await rename(upstream + ".offline", upstream); }
    assert.equal(await repo.head(), head);
    assert.equal(await git("show", ":Paper.md"), "approved");
});

test("canceling the Mac selector leaves pre-staged hunks, files and the remote alone", async t => {
    const {plugin, git, file, remote, repo} = await checkout(t);
    const head = await repo.head();
    await file("Paper.md", "staged"); await plugin.perform("stage", "Paper.md"); await file("Paper.md", "later");
    plugin.showReview = async plan => { assert.deepEqual(Array.from(plan.selected), ["Paper.md"]); return null; };
    await plugin.openChanges();
    assert.equal(await git("show", ":Paper.md"), "staged");
    assert.equal((await remote("rev-parse", "reading/main")).trim(), head);
});

test("pre-existing private commits never travel with newly selected files or their Git history", async t => {
    const {plugin, file, git, remote, repo} = await checkout(t);
    await file("Journal.md", "private committed journal"); await git("add", "Journal.md");
    await git("commit", "-m", "Personal notes"); const privateHead = await repo.head();
    await file("Paper.md", "publish just this"); await plugin.perform("stage", "Paper.md");
    await plugin.run(true);
    assert.equal(await remote("show", "reading/main:Paper.md"), "publish just this");
    await assert.rejects(remote("show", "reading/main:Journal.md"));
    assert.equal(await git("show", "HEAD:Journal.md"), "private committed journal");
    assert.ok(!(await remote("rev-list", "reading/main")).includes(privateHead));
    await file("Next.md", "second selection"); await plugin.perform("stage", "Next.md"); await plugin.run(true);
    assert.equal(await remote("show", "reading/main:Next.md"), "second selection");
    await assert.rejects(remote("show", "reading/main:Journal.md"));
    assert.equal((await repo.status()).staged.length, 0);
});

test("resolving a selected merge also reviews a restored draft without sending the draft", async t => {
    const c = await checkout(t);
    const {plugin, file, repo, remote, folder, notices} = c;
    await file("Draft.md", "common"); await plugin.perform("stage", "Draft.md"); await plugin.run(true);
    await phoneEdit(c, {"Paper.md": "phone paper", "Draft.md": "phone draft"});
    await file("Paper.md", "local paper"); await file("Draft.md", "local draft");
    const phases = [];
    plugin.showReview = async plan => {
        if (plan.selection) return {selected: new Set(["Paper.md"])};
        phases.push(plan.conflicts.map(entry => entry.path).join(","));
        return {conflicts: new Map(plan.conflicts.map(entry => [entry.path, "local"]))};
    };
    await plugin.openChanges();
    assert.match(notices.at(-1), /Pushed/);
    assert.deepEqual(phases, ["Paper.md", "Draft.md"]);
    assert.equal(await remote("show", "reading/main:Paper.md"), "local paper");
    assert.equal(await remote("show", "reading/main:Draft.md"), "phone draft");
    assert.equal(await readFile(join(folder, "Draft.md"), "utf8"), "local draft");
    assert.equal((await repo.status()).staged.length, 0);
});

test("a 1.5 failed upload and a fresh selection both retry without publishing a private ancestor", async t => {
    const {plugin, git, file, repo, remote, storage} = await checkout(t);
    await file("Journal.md", "local only"); await git("add", "Journal.md"); await git("commit", "-m", "private ancestor");
    await file("Old.md", "old upload"); await git("add", "Old.md"); await git("commit", "-m", "old pending");
    const {blobOid} = await import("../src/oid.js");
    const url = (await git("remote", "get-url", "--push", "--all", "--", "origin")).trimEnd();
    storage.set("vault-branch-sync.pending-push.v1.refs/heads/main", {
        sha: await repo.head(), remote: "origin", ref: "refs/heads/reading/main", destination: await blobOid(new TextEncoder().encode(url))
    });
    await file("Next.md", "new selection"); await plugin.perform("stage", "Next.md"); await plugin.run(true);
    assert.equal(await remote("show", "reading/main:Next.md"), "new selection");
    assert.equal(await remote("show", "reading/main:Old.md"), "old upload");
    await assert.rejects(remote("show", "reading/main:Journal.md"));
});

test("a partly staged note keeps its unchecked hunk when the same sync receives another paragraph", async t => {
    const c = await checkout(t);
    const {plugin, file, git, remote, folder} = c;
    const lines = Array.from({length: 24}, (_, i) => "line " + (i + 1)).join("\n") + "\n";
    await file("Paper.md", lines); await plugin.perform("stage", "Paper.md"); await plugin.run(true);
    await phoneEdit(c, {"Paper.md": lines.replace("line 12\n","from phone\n")});
    const staged = lines.replace("line 1\n", "approved\n");
    await file("Paper.md", staged); await plugin.perform("stage", "Paper.md");
    await file("Paper.md", staged.replace("line 24\n", "still private\n"));
    plugin.showReview = async plan => { assert.equal(plan.selection, true); return {selected: new Set(plan.selected)}; };
    await plugin.openChanges();
    const published = staged.replace("line 12\n", "from phone\n");
    assert.equal(await remote("show", "reading/main:Paper.md"), published);
    assert.equal(await readFile(join(folder, "Paper.md"), "utf8"), published.replace("line 24\n", "still private\n"));
    assert.equal(await git("diff", "--cached", "--name-only"), "");
});
