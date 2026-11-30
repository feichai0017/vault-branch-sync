import {ItemView} from "obsidian";
import {panelLabel} from "./review.js";

// Obsidian may restore this tab from a saved 1.6 workspace at startup or later.
export const retiredViewType = "vault-branch-sync-changes";

export class RetiredGitView extends ItemView {
    getViewType() { return retiredViewType; }
    getDisplayText() { return panelLabel(); }

    async onOpen() {
        const {leaf} = this;
        this.app.workspace.onLayoutReady(() => {
            this.containerEl.ownerDocument.defaultView.setTimeout(() => {
                if (leaf.getViewState().type === retiredViewType) leaf.detach();
            }, 0);
        });
    }
}
