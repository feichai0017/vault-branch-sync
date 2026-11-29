import assert from "node:assert/strict";
import test from "node:test";
import {runInNewContext} from "node:vm";
import {build} from "esbuild";

const bundle = await build({entryPoints: ["src/review.js"], bundle: true, format: "cjs", write: false, external: ["obsidian"]});

// Exercise the phone preview with the same button, checkbox and close events as Obsidian.
function preview(plan) {
    const buttons = [], inputs = [];
    class Element {
        constructor() { this.events = {}; }
        addClass() {} setAttribute() {} empty() {} appendChild() {}
        createDiv() { return new Element(); }
        createSpan() { return new Element(); }
        createEl(tag, options) {
            const child = new Element();
            if (tag === "input") inputs.push(child);
            child.label = options?.text;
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
        constructor() { this.descEl = new Element(); }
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
        async () => ({}), choice => {result = choice;});
    modal.onOpen();
    return {buttons, inputs, modal, result: () => result};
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
