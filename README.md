# Vault Branch Sync

Sync notes and attachments between desktop and mobile through a private GitHub repository. Each device keeps a local copy for offline writing. Install Vault Branch Sync on each device. The sync panel uses system Git with an existing desktop checkout. On phones it connects directly to GitHub. [中文使用说明](README.zh-CN.md)

## Connect a vault

For an existing desktop checkout, open the vault and select the sync icon to choose files. A new desktop installation detects a checkout at the vault root. The following steps set up a direct GitHub connection on a phone or in a vault without a checkout.

1. Use Obsidian 1.11.4 or later. Install **Vault Branch Sync** and enable it under **Community plugins**. To install a GitHub release manually, place its `main.js`, `manifest.json` and `styles.css` together in `.obsidian/plugins/vault-branch-sync/`, then reload Obsidian. [Download a release](https://github.com/feichai0017/vault-branch-sync/releases/latest)
2. Create a **private** GitHub repository for the vault, or choose an existing private repository. The default branch of an empty repository works too. To sync with a different branch, create it on GitHub first.
3. In **Settings → Vault Branch Sync**, enter `owner/repository`. Leave **Branch** blank to use the repository's default branch. Create a fine-grained GitHub token, select only this repository and grant **Contents → Read and write**. Paste the token into the plugin and select **Save connection**. [GitHub token instructions](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
4. Close Settings. Use the sync icon or the **Open sync panel** command, then click **Sync**. The first sync downloads the branch and preserves local drafts. For an empty repository, then select **Open sync panel** on the device with your notes and choose the files for the first upload. A switch to another repository, branch or file scope starts with another download. For that first upload to an empty repository, GitHub initializes the branch with one selected file and commits any remaining selection in a second commit.

## Daily use

Mac, iPhone and iPad open the same **Sync changes** window from the sync icon or the **Sync with GitHub** command. Click a filename to expand its diff and click again to collapse it. Check individual files or choose **Select all**, review the selected count, then click **Sync**. The plugin receives the latest branch changes before sending your selection. To receive only, use **Clear selection → Sync**. For example, select a paper note, its diagram and its index to leave an unfinished journal entry on this device. **Cancel** closes the file selector.

When you select a note, **Changed figures linked from selected notes** lists eligible new or edited pictures. Choose **Include figure** for each file you want. Links and embeds are resolved from the note's location. A linked Excalidraw source or SVG can also suggest its changed counterpart.

In settings, enable **Receive when opening or returning to this vault** on each device where you want it. Opening the vault or returning to the app downloads incoming changes. Independent Markdown edits merge on this device. Overlapping edits wait for your decision. **Sync status on this device** and the **Show sync status** command show the last successful sync and the latest counts. The desktop status bar also shows the time.

### Merge two edits to a note

If a laptop fixes a formula and a phone adds a paragraph elsewhere in the same note, selecting the note and clicking **Sync** merges and uploads both edits. Independent changes to an unchecked note can merge locally while its unpublished edits stay on the device.

When edits overlap, **Resolve conflicts** shows the common version, the device's lines and the GitHub lines for supported Markdown files. Choose **Merge paragraphs** to resolve individual sections or choose a whole version. **Continue** resumes the same sync. **Cancel** pauses without pushing the unresolved batch. Direct GitHub connections also offer **Keep both**, which writes a copy under `Sync conflicts/`. Text comparison supports consistently encoded UTF-8 Markdown up to 512 KiB and 10,000 lines per version.

### Restore an earlier version

With a Markdown note open, run **View note history** from the command palette or its file menu. Select **Preview** beside a commit and **Restore as a copy**. The copy is placed beside your note and includes the short commit ID in its name. Existing copies keep their contents. The history lists commits for the note's current path on the connected branch, 20 at a time. Copies remain local until you select them for a commit.

## Review changes in a desktop checkout

Install Git on the computer and open the checkout root as the vault. **Settings → Vault Branch Sync → Use system Git on this device** uses that repository's index, upstream and Git credentials. Existing desktop users who enabled Git integration in 1.4 keep their checkout and pending push. The previous commit message, date format, push permission and startup pull setting are imported on upgrade. You can disable the separate Git community plugin.

Click a filename in the sync panel to inspect its line-by-line diff. To send part of a note, choose **Stage hunk** on the edits you want and click **Sync** in the same panel. A partially staged file shows separate sections for the staged version and additional unstaged edits. **More Git actions** lets you commit the checked files locally or push all existing local commits on the branch. Expand **Obsidian settings** to inspect configuration files and deletions.

Sync fetches the remote branch, checkpoints the selected index locally, integrates the received revision and then pushes. If the checkout already contains independently created unpublished commits, the daily sync publishes only the selected paths. A failed push keeps a local checkpoint. Select **Previously selected commit** in the next sync to retry. **Pull when opening this vault** can also fast-forward a clean checkout at startup.

## What travels

- Visible vault files, including Markdown, canvases, bases and binary attachments, are eligible for sync. A root or nested `.gitignore` can exclude new local files. Previously tracked files continue to sync.
- **Include settings and themes** also transfers portable settings such as appearance and hotkeys, theme files and CSS snippets. Use the same configuration folder name across devices to share those files. Reopen the vault to apply downloaded appearance changes.
- Direct GitHub sync skips Git metadata, hidden directories, community plugin programs, plugin enable lists, plugin credentials and device workspace layouts. In desktop Git mode your checkout's tracked files, ignore rules and staging area determine what you commit.
- GitHub limits individual Git blobs to 100 MiB. This plugin uses ordinary Git blobs for attachments. Keep Git LFS material in a Git LFS workflow.

## Network and privacy

In direct GitHub mode the plugin contacts `api.github.com` when you connect, sync, view note history or restore a revision. On desktop it launches the installed `git` executable for checkout operations. Pull and push connect to the remote configured in that checkout using the computer’s Git credentials. Downloads use your chosen private repository. Uploading selected files requires a manual sync. The plugin verifies downloaded Git blobs and checks the expected branch revision before updating it. A newer push triggers a fresh comparison.

Your token is kept in Obsidian's secret storage on the device. The connection and last-seen file revisions are local to the vault. The plugin has no telemetry, analytics or intermediary server.

## Development

Install Node.js 22 or later and run:

```sh
npm ci
npm test
npm run build
```

The build writes `main.js` beside `manifest.json`. Tests use disposable folders and synthetic vault files, including two-device merges, interrupted transfers, history restores and figure selection. [MIT license](LICENSE) · [node-ignore](https://github.com/kaelzhang/node-ignore) · [node-diff3](https://github.com/bhousel/node-diff3)

## Verify a release

Download `main.js` from the release you want to install, then run this command in its folder with the GitHub CLI.

```sh
gh attestation verify main.js --repo feichai0017/vault-branch-sync --signer-workflow feichai0017/vault-branch-sync/.github/workflows/release-provenance.yml --deny-self-hosted-runners
```

The same verification command accepts `styles.css`. The workflow compares the published stylesheet against the tagged source and signs its digest.

Publish each GitHub release with `main.js`, `manifest.json` and `styles.css` attached. GitHub Actions rebuilds the tagged source, runs the tests, and signs the SHA-256 digest only if the build matches the published `main.js` byte for byte. To backfill a published release, run **Release provenance** from the Actions tab and enter its tag. The signed record includes the source commit used for the rebuild. [Release workflow](.github/workflows/release-provenance.yml)
