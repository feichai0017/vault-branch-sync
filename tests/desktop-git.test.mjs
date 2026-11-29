import test from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {access, mkdtemp, mkdir, readFile, rename, rm, writeFile} from "node:fs/promises";
import {webcrypto} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import {promisify} from "node:util";
import {runInNewContext} from "node:vm";
import {build} from "esbuild";

const bundle = await build({entryPoints: ["src/plugin.js"], bundle: true, write: false, format: "cjs", external: ["obsidian", "child_process"]});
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
        assert.equal(name, "child_process");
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
    assert.match(notices.at(-1), /Nothing staged/);
});

test("empty-index retry after restart pushes the saved commit to the same destination only", async t => {
    const {plugin, folder, storage, upstream, git, remote, file, notices} = await checkout(t);
    await file("Paper.md", "selected");
    await plugin.perform("stage", "Paper.md");
    await rename(upstream, upstream + ".offline");
    try { await plugin.run(true); } finally { await rename(upstream + ".offline", upstream); }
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
    await rename(upstream, upstream + ".offline");
    try { await plugin.run(true); } finally { await rename(upstream + ".offline", upstream); }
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
    assert.match(notices.at(-1), /Nothing staged/);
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
    await plugin.run(true);
    assert.match(notices.at(-1), /Another device pushed first/);
    assert.equal(await remote("show", "reading/main:Paper.md"), "phone revision\n");
    await plugin.run(false);
    assert.deepEqual(Array.from((await repo.status()).conflicted, x => x.path), ["Paper.md"]);
    await plugin.perform("push");
    assert.match(notices.at(-1), /Finish the merge/);
    await file("Paper.md", "phone and Mac revisions\n");
    await plugin.perform("stage", "Paper.md");
    await plugin.perform("commit");
    await plugin.perform("push");
    assert.equal(await remote("show", "reading/main:Paper.md"), "phone and Mac revisions\n");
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
