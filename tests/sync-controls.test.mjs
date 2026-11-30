import assert from "node:assert/strict";
import test from "node:test";
import {runInNewContext} from "node:vm";
import {build} from "esbuild";

const bundle = await build({entryPoints: ["src/review.js"], bundle: true, format: "cjs", write: false, external: ["obsidian"]});

// Exercise the phone preview with the same button, checkbox and close events as Obsidian.
function preview(plan, compare = async () => ({kind: "attachment"})) {
    const buttons = [], inputs = [], elements = [];
    class Element {
        constructor() { this.events = {}; this.attrs = {}; this.children = []; elements.push(this); }
        addClass() {} setAttribute(key, value) { this.attrs[key] = value; }
        empty() { this.label = ""; this.children = []; }
        setText(value) { this.empty(); this.label = value; }
        appendText(value) { this.label = (this.label || "") + value; }
        appendChild(child) { this.children.push(child); }
        createDiv(options) { return this.createEl("div", options); }
        createSpan(options) { return this.createEl("span", options); }
        createEl(tag, options) {
            const child = new Element();
            if (tag === "input") inputs.push(child);
            child.tag = tag; child.label = options?.text; child.cls = options?.cls;
            this.children.push(child);
            return child;
        }
        addEventListener(name, handler) { this.events[name] = handler; }
    }
    class Button {
        setButtonText(text) { this.text = text; return this; }
        setDisabled(value) { this.disabled = value; return this; }
        setCta() { return this; }
        onClick(callback) { this.click = callback; return this; }
    }
    class Setting {
        constructor() { this.settingEl = new Element(); this.descEl = new Element(); }
        setName() { return this; } setHeading() { return this; } setDesc(value) { this.description = value; return this; }
        addButton(setup) { const button = new Button(); buttons.push(button); setup(button); return this; }
    }
    const module = {exports: {}};
    const obsidian = {getLanguage: () => "zh", Setting, Modal: class {
        constructor() {this.contentEl = new Element();}
        setTitle() {} close() {this.onClose();}
    }};
    runInNewContext(bundle.outputFiles[0].text, {module, TextEncoder, require: () => obsidian});
    let result;
    const modal = new module.exports.SyncReview({}, {selection: true, incoming: [], outgoing: [], conflicts: [], canSend: true, ...plan},
        compare, choice => {result = choice;});
    modal.onOpen();
    return {buttons, inputs, elements, modal, result: () => result};
}

test("the shared selector supports all, clear, receiving only, and individual file selection", () => {
    const {buttons, inputs, modal, result} = preview({outgoing: [{path: "A.md", here: "a"}, {path: "B.png", here: "b"}]});
    assert.equal(modal.applyButton.disabled, false);
    buttons.find(b => b.text === "全选").click();
    assert.equal(modal.applyButton.text, "同步");
    assert.equal(modal.actions.description, "已选 2 / 2");
    assert.ok(inputs.every(input => input.checked));
    buttons.find(b => b.text === "清空选择").click();
    assert.ok(inputs.every(input => !input.checked));
    assert.equal(modal.applyButton.disabled, false);
    inputs[1].checked = true;
    inputs[1].events.change();
    assert.equal(modal.actions.description, "已选 1 / 2");
    modal.applyButton.click();
    assert.deepEqual([...result().selected], ["B.png"]);
});

test("receive-only actions stay available without selecting an upload", () => {
    const {modal, result} = preview({incoming: [{path: "Phone.md", there: "a"}]});
    assert.equal(modal.applyButton.text, "同步");
    assert.equal(modal.applyButton.disabled, false);
    modal.applyButton.click();
    assert.equal(result().selected.size, 0);
});

test("a filename opens an inline preview without selecting it, including settings and binary files on mobile", async () => {
    const reads = [];
    const config = ".obsidian/appearance.json";
    const {elements, modal, result} = preview({outgoing: [{path: config, here: "a"}, {path: "fig.png", here: "b"}]}, async row => {
        reads.push(row.path);
        return row.path === config ? {kind: "lines", changes: [{side: "local", number: 2, text: "theme"}]} : {kind: "attachment"};
    });
    const file = path => elements.find(el => el.tag === "button" && el.attrs["aria-label"] === path);
    const detail = name => elements.find(el => el.id === name.attrs["aria-controls"]);
    assert.deepEqual(reads, []);
    await file(config).events.click();
    assert.equal(file(config).attrs["aria-expanded"], "true");
    assert.equal(detail(file(config)).hidden, false);
    assert.ok(elements.some(el => el.label === "theme"));
    assert.equal(modal.actions.description, "已选 0 / 2");
    await file("fig.png").events.click();
    assert.equal(detail(file(config)).hidden, true);
    assert.ok(elements.some(el => el.label?.includes("同步整个文件")));
    await file(config).events.click();
    assert.deepEqual(reads, [config, "fig.png"]);
    assert.ok(!elements.some(el => el.tag === "summary" && el.label === "查看差异"));
    modal.applyButton.click();
    assert.equal(result().selected.size, 0);
});

test("a hunk updates the selection in place and Sync waits for the reviewed index", async () => {
    const row = {path: "A.md", here: true, group: "unstaged"};
    let finishEdit;
    const {modal, elements, inputs, buttons, result} = preview({outgoing: [row], gitOptions: {push: true},
        diff: async change => [{group: change.group, patch: "@@ -1 +1 @@\n-old\n+new", hunks: [{body: "@@ -1 +1 @@\n-old\n+new"}]}],
        editHunk: () => new Promise(done => {finishEdit = done;})});
    const file = elements.find(el => el.attrs["aria-label"] === "A.md");
    await file.events.click();
    const pending = elements.find(el => el.label === "暂存这段").events.click();
    assert.equal(modal.applyButton.disabled, true);
    modal.applyButton.click();
    assert.equal(result(), undefined);
    finishEdit({...row, group: "staged"});
    await pending;
    assert.equal(inputs[0].checked, true);
    assert.ok(elements.some(el => el.label === "取消暂存这段"));
    assert.equal(file.attrs["aria-expanded"], "true");
    buttons.find(b => b.text === "仅提交到本机").click();
    assert.deepEqual([...result().selected], ["A.md"]);
    assert.equal(result().action, "commit");
});

test("a failed preview can be reopened without starting a sync", async () => {
    let calls = 0;
    const {elements, modal} = preview({outgoing: [{path: "A.md", here: "b"}]}, async () => {
        if (++calls === 1) throw new Error("offline");
        return {kind: "paragraphs", changes: []};
    });
    const file = elements.find(el => el.attrs["aria-label"] === "A.md");
    await file.events.click();
    assert.ok(elements.some(el => el.label === "offline"));
    await file.events.click(); await file.events.click();
    assert.equal(calls, 2);
    assert.equal(modal.selected.size, 0);
});
