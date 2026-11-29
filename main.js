/* Includes node-ignore.
Copyright (c) 2013 Kael Zhang <i@kael.me>, contributors
http://kael.me/

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Includes node-diff3.
### The MIT License (MIT)

diff function extracted from Project Synchrotron.

For more detail please visit:
- https://leastfixedpoint.com/tonyg/kcbbs/projects/synchrotron.html
- https://github.com/tonyg/synchrotron

Copyright (c) 2006, 2008 Tony Garnock-Jones &lt;tonyg@lshift.net&gt;<br/>
Copyright (c) 2006, 2008 LShift Ltd. &lt;query@lshift.net&gt;<br/>
Copyright (c) 2019-2026 Bryan Housel &lt;bhousel@gmail.com&gt;<br/>

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation files
(the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of the Software,
and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS
BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN
ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/ignore/index.js
var require_ignore = __commonJS({
  "node_modules/ignore/index.js"(exports, module2) {
    function makeArray(subject) {
      return Array.isArray(subject) ? subject : [subject];
    }
    var UNDEFINED = void 0;
    var EMPTY = "";
    var SPACE = " ";
    var ESCAPE = "\\";
    var REGEX_TEST_BLANK_LINE = /^\s+$/;
    var REGEX_INVALID_TRAILING_BACKSLASH = /(?:[^\\]|^)\\$/;
    var REGEX_REPLACE_LEADING_EXCAPED_EXCLAMATION = /^\\!/;
    var REGEX_REPLACE_LEADING_EXCAPED_HASH = /^\\#/;
    var REGEX_SPLITALL_CRLF = /\r?\n/g;
    var REGEX_TEST_INVALID_PATH = /^\.{0,2}\/|^\.{1,2}$/;
    var REGEX_TEST_TRAILING_SLASH = /\/$/;
    var SLASH = "/";
    var TMP_KEY_IGNORE = "node-ignore";
    if (typeof Symbol !== "undefined") {
      TMP_KEY_IGNORE = Symbol.for("node-ignore");
    }
    var KEY_IGNORE = TMP_KEY_IGNORE;
    var define = (object, key, value) => {
      Object.defineProperty(object, key, { value });
      return value;
    };
    var REGEX_REGEXP_RANGE = /([0-z])-([0-z])/g;
    var RETURN_FALSE = () => false;
    var sanitizeRange = (range) => range.replace(
      REGEX_REGEXP_RANGE,
      (match, from, to) => from.charCodeAt(0) <= to.charCodeAt(0) ? match : EMPTY
    );
    var cleanRangeBackSlash = (slashes) => {
      const { length } = slashes;
      return slashes.slice(0, length - length % 2);
    };
    var REPLACERS = [
      [
        // Remove BOM
        // TODO:
        // Other similar zero-width characters?
        /^\uFEFF/,
        () => EMPTY
      ],
      // > Trailing spaces are ignored unless they are quoted with backslash ("\")
      [
        // (a\ ) -> (a )
        // (a  ) -> (a)
        // (a ) -> (a)
        // (a \ ) -> (a  )
        /((?:\\\\)*?)(\\?\s+)$/,
        (_, m1, m2) => m1 + (m2.indexOf("\\") === 0 ? SPACE : EMPTY)
      ],
      // Replace (\ ) with ' '
      // (\ ) -> ' '
      // (\\ ) -> '\\ '
      // (\\\ ) -> '\\ '
      [
        /(\\+?)\s/g,
        (_, m1) => {
          const { length } = m1;
          return m1.slice(0, length - length % 2) + SPACE;
        }
      ],
      // Escape metacharacters
      // which is written down by users but means special for regular expressions.
      // > There are 12 characters with special meanings:
      // > - the backslash \,
      // > - the caret ^,
      // > - the dollar sign $,
      // > - the period or dot .,
      // > - the vertical bar or pipe symbol |,
      // > - the question mark ?,
      // > - the asterisk or star *,
      // > - the plus sign +,
      // > - the opening parenthesis (,
      // > - the closing parenthesis ),
      // > - and the opening square bracket [,
      // > - the opening curly brace {,
      // > These special characters are often called "metacharacters".
      [
        /[\\$.|*+(){^]/g,
        (match) => `\\${match}`
      ],
      [
        // > a question mark (?) matches a single character
        /(?!\\)\?/g,
        () => "[^/]"
      ],
      // leading slash
      [
        // > A leading slash matches the beginning of the pathname.
        // > For example, "/*.c" matches "cat-file.c" but not "mozilla-sha1/sha1.c".
        // A leading slash matches the beginning of the pathname
        /^\//,
        () => "^"
      ],
      // replace special metacharacter slash after the leading slash
      [
        /\//g,
        () => "\\/"
      ],
      [
        // > A leading "**" followed by a slash means match in all directories.
        // > For example, "**/foo" matches file or directory "foo" anywhere,
        // > the same as pattern "foo".
        // > "**/foo/bar" matches file or directory "bar" anywhere that is directly
        // >   under directory "foo".
        // Notice that the '*'s have been replaced as '\\*'
        /^\^*\\\*\\\*\\\//,
        // '**/foo' <-> 'foo'
        () => "^(?:.*\\/)?"
      ],
      // starting
      [
        // there will be no leading '/'
        //   (which has been replaced by section "leading slash")
        // If starts with '**', adding a '^' to the regular expression also works
        /^(?=[^^])/,
        function startingReplacer() {
          return !/\/(?!$)/.test(this) ? "(?:^|\\/)" : "^";
        }
      ],
      // two globstars
      [
        // Use lookahead assertions so that we could match more than one `'/**'`
        /\\\/\\\*\\\*(?=\\\/|$)/g,
        // Zero, one or several directories
        // should not use '*', or it will be replaced by the next replacer
        // Check if it is not the last `'/**'`
        (_, index, str) => index + 6 < str.length ? "(?:\\/[^\\/]+)*" : "\\/.+"
      ],
      // normal intermediate wildcards
      [
        // Never replace escaped '*'
        // ignore rule '\*' will match the path '*'
        // 'abc.*/' -> go
        // 'abc.*'  -> skip this rule,
        //    coz trailing single wildcard will be handed by [trailing wildcard]
        /(^|[^\\]+)(\\\*)+(?=.+)/g,
        // '*.js' matches '.js'
        // '*.js' doesn't match 'abc'
        (_, p1, p2) => {
          const unescaped = p2.replace(/\\\*/g, "[^\\/]*");
          return p1 + unescaped;
        }
      ],
      [
        // unescape, revert step 3 except for back slash
        // For example, if a user escape a '\\*',
        // after step 3, the result will be '\\\\\\*'
        /\\\\\\(?=[$.|*+(){^])/g,
        () => ESCAPE
      ],
      [
        // '\\\\' -> '\\'
        /\\\\/g,
        () => ESCAPE
      ],
      [
        // > The range notation, e.g. [a-zA-Z],
        // > can be used to match one of the characters in a range.
        // `\` is escaped by step 3
        /(\\)?\[([^\]/]*?)(\\*)($|\])/g,
        (match, leadEscape, range, endEscape, close) => leadEscape === ESCAPE ? `\\[${range}${cleanRangeBackSlash(endEscape)}${close}` : close === "]" ? endEscape.length % 2 === 0 ? `[${sanitizeRange(range)}${endEscape}]` : "[]" : "[]"
      ],
      // ending
      [
        // 'js' will not match 'js.'
        // 'ab' will not match 'abc'
        /(?:[^*])$/,
        // WTF!
        // https://git-scm.com/docs/gitignore
        // changes in [2.22.1](https://git-scm.com/docs/gitignore/2.22.1)
        // which re-fixes #24, #38
        // > If there is a separator at the end of the pattern then the pattern
        // > will only match directories, otherwise the pattern can match both
        // > files and directories.
        // 'js*' will not match 'a.js'
        // 'js/' will not match 'a.js'
        // 'js' will match 'a.js' and 'a.js/'
        (match) => /\/$/.test(match) ? `${match}$` : `${match}(?=$|\\/$)`
      ]
    ];
    var REGEX_REPLACE_TRAILING_WILDCARD = /(^|\\\/)?\\\*$/;
    var MODE_IGNORE = "regex";
    var MODE_CHECK_IGNORE = "checkRegex";
    var UNDERSCORE = "_";
    var TRAILING_WILD_CARD_REPLACERS = {
      [MODE_IGNORE](_, p1) {
        const prefix = p1 ? `${p1}[^/]+` : "[^/]*";
        return `${prefix}(?=$|\\/$)`;
      },
      [MODE_CHECK_IGNORE](_, p1) {
        const prefix = p1 ? `${p1}[^/]*` : "[^/]*";
        return `${prefix}(?=$|\\/$)`;
      }
    };
    var makeRegexPrefix = (pattern) => REPLACERS.reduce(
      (prev, [matcher, replacer]) => prev.replace(matcher, replacer.bind(pattern)),
      pattern
    );
    var isString = (subject) => typeof subject === "string";
    var checkPattern = (pattern) => pattern && isString(pattern) && !REGEX_TEST_BLANK_LINE.test(pattern) && !REGEX_INVALID_TRAILING_BACKSLASH.test(pattern) && pattern.indexOf("#") !== 0;
    var splitPattern = (pattern) => pattern.split(REGEX_SPLITALL_CRLF).filter(Boolean);
    var IgnoreRule = class {
      constructor(pattern, mark, body, ignoreCase, negative, prefix) {
        this.pattern = pattern;
        this.mark = mark;
        this.negative = negative;
        define(this, "body", body);
        define(this, "ignoreCase", ignoreCase);
        define(this, "regexPrefix", prefix);
      }
      get regex() {
        const key = UNDERSCORE + MODE_IGNORE;
        if (this[key]) {
          return this[key];
        }
        return this._make(MODE_IGNORE, key);
      }
      get checkRegex() {
        const key = UNDERSCORE + MODE_CHECK_IGNORE;
        if (this[key]) {
          return this[key];
        }
        return this._make(MODE_CHECK_IGNORE, key);
      }
      _make(mode, key) {
        const str = this.regexPrefix.replace(
          REGEX_REPLACE_TRAILING_WILDCARD,
          // It does not need to bind pattern
          TRAILING_WILD_CARD_REPLACERS[mode]
        );
        const regex = this.ignoreCase ? new RegExp(str, "i") : new RegExp(str);
        return define(this, key, regex);
      }
    };
    var createRule = ({
      pattern,
      mark
    }, ignoreCase) => {
      let negative = false;
      let body = pattern;
      if (body.indexOf("!") === 0) {
        negative = true;
        body = body.substr(1);
      }
      body = body.replace(REGEX_REPLACE_LEADING_EXCAPED_EXCLAMATION, "!").replace(REGEX_REPLACE_LEADING_EXCAPED_HASH, "#");
      const regexPrefix = makeRegexPrefix(body);
      return new IgnoreRule(
        pattern,
        mark,
        body,
        ignoreCase,
        negative,
        regexPrefix
      );
    };
    var RuleManager = class {
      constructor(ignoreCase) {
        this._ignoreCase = ignoreCase;
        this._rules = [];
      }
      _add(pattern) {
        if (pattern && pattern[KEY_IGNORE]) {
          this._rules = this._rules.concat(pattern._rules._rules);
          this._added = true;
          return;
        }
        if (isString(pattern)) {
          pattern = {
            pattern
          };
        }
        if (checkPattern(pattern.pattern)) {
          const rule = createRule(pattern, this._ignoreCase);
          this._added = true;
          this._rules.push(rule);
        }
      }
      // @param {Array<string> | string | Ignore} pattern
      add(pattern) {
        this._added = false;
        makeArray(
          isString(pattern) ? splitPattern(pattern) : pattern
        ).forEach(this._add, this);
        return this._added;
      }
      // Test one single path without recursively checking parent directories
      //
      // - checkUnignored `boolean` whether should check if the path is unignored,
      //   setting `checkUnignored` to `false` could reduce additional
      //   path matching.
      // - check `string` either `MODE_IGNORE` or `MODE_CHECK_IGNORE`
      // @returns {TestResult} true if a file is ignored
      test(path, checkUnignored, mode) {
        let ignored = false;
        let unignored = false;
        let matchedRule;
        this._rules.forEach((rule) => {
          const { negative } = rule;
          if (unignored === negative && ignored !== unignored || negative && !ignored && !unignored && !checkUnignored) {
            return;
          }
          const matched = rule[mode].test(path);
          if (!matched) {
            return;
          }
          ignored = !negative;
          unignored = negative;
          matchedRule = negative ? UNDEFINED : rule;
        });
        const ret = {
          ignored,
          unignored
        };
        if (matchedRule) {
          ret.rule = matchedRule;
        }
        return ret;
      }
    };
    var throwError = (message, Ctor) => {
      throw new Ctor(message);
    };
    var checkPath = (path, originalPath, doThrow) => {
      if (!isString(path)) {
        return doThrow(
          `path must be a string, but got \`${originalPath}\``,
          TypeError
        );
      }
      if (!path) {
        return doThrow(`path must not be empty`, TypeError);
      }
      if (checkPath.isNotRelative(path)) {
        const r = "`path.relative()`d";
        return doThrow(
          `path should be a ${r} string, but got "${originalPath}"`,
          RangeError
        );
      }
      return true;
    };
    var isNotRelative = (path) => REGEX_TEST_INVALID_PATH.test(path);
    checkPath.isNotRelative = isNotRelative;
    checkPath.convert = (p) => p;
    var Ignore = class {
      constructor({
        ignorecase = true,
        ignoreCase = ignorecase,
        allowRelativePaths = false
      } = {}) {
        define(this, KEY_IGNORE, true);
        this._rules = new RuleManager(ignoreCase);
        this._strictPathCheck = !allowRelativePaths;
        this._initCache();
      }
      _initCache() {
        this._ignoreCache = /* @__PURE__ */ Object.create(null);
        this._testCache = /* @__PURE__ */ Object.create(null);
      }
      add(pattern) {
        if (this._rules.add(pattern)) {
          this._initCache();
        }
        return this;
      }
      // legacy
      addPattern(pattern) {
        return this.add(pattern);
      }
      // @returns {TestResult}
      _test(originalPath, cache, checkUnignored, slices) {
        const path = originalPath && checkPath.convert(originalPath);
        checkPath(
          path,
          originalPath,
          this._strictPathCheck ? throwError : RETURN_FALSE
        );
        return this._t(path, cache, checkUnignored, slices);
      }
      checkIgnore(path) {
        if (!REGEX_TEST_TRAILING_SLASH.test(path)) {
          return this.test(path);
        }
        const slices = path.split(SLASH).filter(Boolean);
        slices.pop();
        if (slices.length) {
          const parent2 = this._t(
            slices.join(SLASH) + SLASH,
            this._testCache,
            true,
            slices
          );
          if (parent2.ignored) {
            return parent2;
          }
        }
        return this._rules.test(path, false, MODE_CHECK_IGNORE);
      }
      _t(path, cache, checkUnignored, slices) {
        if (path in cache) {
          return cache[path];
        }
        if (!slices) {
          slices = path.split(SLASH).filter(Boolean);
        }
        slices.pop();
        if (!slices.length) {
          return cache[path] = this._rules.test(path, checkUnignored, MODE_IGNORE);
        }
        const parent2 = this._t(
          slices.join(SLASH) + SLASH,
          cache,
          checkUnignored,
          slices
        );
        return cache[path] = parent2.ignored ? parent2 : this._rules.test(path, checkUnignored, MODE_IGNORE);
      }
      ignores(path) {
        return this._test(path, this._ignoreCache, false).ignored;
      }
      createFilter() {
        return (path) => !this.ignores(path);
      }
      filter(paths) {
        return makeArray(paths).filter(this.createFilter());
      }
      // @returns {TestResult}
      test(path) {
        return this._test(path, this._testCache, true);
      }
    };
    var factory = (options) => new Ignore(options);
    var isPathValid = (path) => checkPath(path && checkPath.convert(path), path, RETURN_FALSE);
    var setupWindows = () => {
      const makePosix = (str) => /^\\\\\?\\/.test(str) || /["<>|\u0000-\u001F]+/u.test(str) ? str : str.replace(/\\/g, "/");
      checkPath.convert = makePosix;
      const REGEX_TEST_WINDOWS_PATH_ABSOLUTE = /^[a-z]:\//i;
      checkPath.isNotRelative = (path) => REGEX_TEST_WINDOWS_PATH_ABSOLUTE.test(path) || isNotRelative(path);
    };
    if (
      // Detect `process` so that it can run in browsers.
      typeof process !== "undefined" && process.platform === "win32"
    ) {
      setupWindows();
    }
    module2.exports = factory;
    factory.default = factory;
    module2.exports.isPathValid = isPathValid;
    define(module2.exports, Symbol.for("setupWindows"), setupWindows);
  }
});

// src/plugin.js
var plugin_exports = {};
__export(plugin_exports, {
  default: () => VaultBranchSync
});
module.exports = __toCommonJS(plugin_exports);
var import_obsidian4 = require("obsidian");

// src/review.js
var import_obsidian = require("obsidian");

// src/oid.js
var utf8 = new TextEncoder();
var validOid = (value) => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
async function blobOid(data) {
  const bytes = new Uint8Array(data);
  const header = utf8.encode("blob " + bytes.length + "\0");
  const blob = new Uint8Array(header.length + bytes.length);
  blob.set(header);
  blob.set(bytes, header.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", blob));
  return Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
}

// src/compare.js
var maxPreviewBytes = 512 * 1024;
var maxCells = 16e4;
function isMarkdownNote(path) {
  return /\.md$/i.test(path) && !/\.excalidraw\.md$/i.test(path);
}
function isDrawingText(text) {
  const header = text.slice(0, 2e3).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n---")[0];
  return header.startsWith("---\n") && /^excalidraw-plugin:/m.test(header);
}
function compareParagraphs(local, remote) {
  const paragraphs = (text) => text ? text.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/) : [];
  const leftText = paragraphs(local), rightText = paragraphs(remote);
  let start = 0, leftEnd = leftText.length, rightEnd = rightText.length;
  while (start < leftEnd && start < rightEnd && leftText[start] === rightText[start]) start++;
  while (leftEnd > start && rightEnd > start && leftText[leftEnd - 1] === rightText[rightEnd - 1]) {
    leftEnd--;
    rightEnd--;
  }
  const left = leftText.slice(start, leftEnd), right = rightText.slice(start, rightEnd);
  const width = right.length + 1;
  if ((left.length + 1) * width > maxCells) {
    return {
      kind: "excerpts",
      number: start + 1,
      local: left.join("\n\n").slice(0, 3500),
      remote: right.join("\n\n").slice(0, 3500)
    };
  }
  const lengths = new Uint32Array((left.length + 1) * width);
  for (let i2 = left.length - 1; i2 >= 0; i2--) {
    for (let j2 = right.length - 1; j2 >= 0; j2--) {
      const pos = i2 * width + j2;
      lengths[pos] = left[i2] === right[j2] ? 1 + lengths[pos + width + 1] : Math.max(lengths[pos + width], lengths[pos + 1]);
    }
  }
  const changes = [];
  let i = 0, j = 0;
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      i++;
      j++;
    } else if (i < left.length && (j === right.length || lengths[(i + 1) * width + j] >= lengths[i * width + j + 1])) {
      changes.push({ side: "local", number: start + i + 1, text: left[i++] });
    } else {
      changes.push({ side: "remote", number: start + j + 1, text: right[j++] });
    }
  }
  return { kind: "paragraphs", changes };
}
async function compareNote(change, adapter, api, remoteSize) {
  if (!isMarkdownNote(change.path)) return { kind: "attachment" };
  await adapter.flush?.(change.path);
  const stat = await adapter.stat(change.path);
  if (Boolean(stat) !== Boolean(change.here) || stat?.type === "folder") {
    throw new Error("Local file changed. Reopen the review: " + change.path);
  }
  if (stat?.size > maxPreviewBytes || remoteSize > maxPreviewBytes) return { kind: "large" };
  const [local, remote] = await Promise.all([
    change.here ? adapter.readBinary(change.path) : null,
    change.there ? api.readBlob(change.there) : null
  ]);
  if (local && await blobOid(local) !== change.here) throw new Error("Local file changed. Reopen the review: " + change.path);
  if (local?.byteLength > maxPreviewBytes || remote?.byteLength > maxPreviewBytes) return { kind: "large" };
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let left, right;
  try {
    left = local ? decoder.decode(local) : "";
    right = remote ? decoder.decode(remote) : "";
  } catch {
    return { kind: "attachment" };
  }
  if (isDrawingText(left) || isDrawingText(right)) return { kind: "attachment" };
  return compareParagraphs(left, right);
}

// src/review.js
var t = (en, zh) => (0, import_obsidian.getLanguage)().startsWith("zh") ? zh : en;
var syncLabel = () => t("Sync", "\u540C\u6B65");
var receiveLabel = () => t("Receive updates", "\u63A5\u6536\u66F4\u65B0");
var panelLabel = () => t("Sync changes", "\u540C\u6B65\u66F4\u6539");
function fileRow(parent2, path, status, options) {
  const row = parent2.createDiv({ cls: "vbs-file" });
  let checkbox;
  if (options.onCheck) {
    checkbox = row.createEl("input", { attr: { type: "checkbox", "aria-label": options.checkLabel + " \xB7 " + path } });
    checkbox.checked = Boolean(options.checked);
    checkbox.addEventListener("change", () => options.onCheck(checkbox.checked));
  }
  const name = row.createEl(options.open ? "button" : "span", { cls: "vbs-file-name" });
  name.title = path;
  if (options.open) {
    name.type = "button";
    name.setAttribute("aria-label", path);
    name.addEventListener("click", options.open);
  }
  const slash = path.lastIndexOf("/");
  name.createSpan({ text: path.slice(slash + 1) });
  if (slash >= 0) name.createEl("small", { text: path.slice(0, slash) });
  row.createEl("small", { text: status, cls: "vbs-file-status" });
  return { row, checkbox };
}
function editLabel(before, after) {
  if (!after) return t("Deleted", "\u5220\u9664");
  return before ? t("Modified", "\u4FEE\u6539") : t("Added", "\u65B0\u589E");
}
function showText(el, text) {
  const paragraph = el.createEl("p");
  for (const [index, line] of text.split("\n").entries()) {
    if (index) paragraph.createEl("br");
    paragraph.appendText(line);
  }
}
function renderComparison(el, comparison) {
  const side = (name) => name === "local" ? t("This device", "\u672C\u673A") : "GitHub";
  if (comparison.kind === "large" || comparison.kind === "attachment") {
    el.createEl("p", { text: comparison.kind === "large" ? t("Paragraph previews support notes up to 512 KiB per version.", "\u6BB5\u843D\u5BF9\u6BD4\u652F\u6301\u6BCF\u4E2A\u7248\u672C\u4E0D\u8D85\u8FC7 512 KiB \u7684\u7B14\u8BB0\u3002") : t("This is a drawing or binary attachment. Keep both to inspect the two files.", "\u8FD9\u662F\u7ED8\u56FE\u6216\u4E8C\u8FDB\u5236\u9644\u4EF6\uFF0C\u53EF\u4FDD\u7559\u4E24\u4EFD\u540E\u5206\u522B\u67E5\u770B\u3002") });
    return;
  }
  if (comparison.kind === "excerpts") {
    el.createEl("p", { text: t("Showing excerpts from the first differing paragraph", "\u4EE5\u4E0B\u8282\u9009\u4ECE\u4E24\u4EFD\u7B14\u8BB0\u7684\u9996\u4E2A\u5DEE\u5F02\u6BB5\u843D\u5F00\u59CB") + " \xB7 " + comparison.number });
    for (const name of ["local", "remote"]) {
      el.createEl("strong", { text: side(name) });
      showText(el, comparison[name]);
    }
    return;
  }
  if (!comparison.changes.length) {
    el.createEl("p", { text: t("Paragraph text matches after normalizing line endings.", "\u7EDF\u4E00\u6362\u884C\u683C\u5F0F\u540E\uFF0C\u4E24\u8FB9\u7684\u6BB5\u843D\u6587\u5B57\u4E00\u81F4\u3002") });
    return;
  }
  for (const item of comparison.changes.slice(0, 80)) {
    el.createEl("strong", { text: side(item.side) + t(" \xB7 paragraph ", " \xB7 \u7B2C ") + item.number + t("", " \u6BB5") });
    showText(el, item.text.length > 3500 ? item.text.slice(0, 3500) + "\u2026" : item.text);
  }
  if (comparison.changes.length > 80) el.createEl("p", { text: t("Showing the first 80 differing paragraphs.", "\u4EE5\u4E0A\u4E3A\u524D 80 \u4E2A\u5DEE\u5F02\u6BB5\u843D\u3002") });
}
var SyncReview = class extends import_obsidian.Modal {
  constructor(app, plan, compare, finish, figures = () => []) {
    super(app);
    this.plan = plan;
    this.compare = compare;
    this.finish = finish;
    this.figures = figures;
    this.selected = new Set(plan.selected || []);
    this.conflicts = /* @__PURE__ */ new Map();
    this.result = null;
    this.retry = Boolean(plan.pending);
  }
  onOpen() {
    const selection = this.plan.selection === true;
    this.setTitle(selection ? panelLabel() : t("Resolve conflicts", "\u5904\u7406\u51B2\u7A81"));
    const el = this.contentEl;
    el.addClass("vbs-review");
    if (selection) el.createEl("p", { text: this.plan.hint || t("Receive the latest changes, then send only the files you select. Select nothing to receive only.", "\u5148\u63A5\u6536\u6700\u65B0\u6539\u52A8\uFF0C\u518D\u4E0A\u4F20\u52FE\u9009\u7684\u6587\u4EF6\u3002\u4E0D\u52FE\u6587\u4EF6\u65F6\u53EA\u63A5\u6536\u3002") });
    this.actions = new import_obsidian.Setting(el).addButton((b) => b.setButtonText(t("Cancel", "\u53D6\u6D88")).onClick(() => this.close())).addButton((b) => {
      this.applyButton = b.setButtonText(selection ? syncLabel() : t("Continue", "\u7EE7\u7EED")).setCta().onClick(() => {
        this.result = { selected: this.selected, conflicts: this.conflicts, retry: this.retry };
        this.close();
      });
    });
    this.actions.descEl.setAttribute("aria-live", "polite");
    if (!selection && this.plan.incoming.length) {
      const section = el.createEl("details");
      section.createEl("summary", { text: t("Receive from GitHub", "\u4ECE GitHub \u63A5\u6536") + " (" + this.plan.incoming.length + ")" });
      const list = section.createEl("ul");
      for (const change of this.plan.incoming) {
        const row = list.createEl("li", { text: editLabel(change.before, change.there) + " \xB7 " + change.path });
        this.showComparison(row, change);
      }
    }
    if (selection && this.plan.pending) {
      const { checkbox } = fileRow(el, t("Previously selected commit", "\u4E0A\u6B21\u5F85\u540C\u6B65\u7684\u63D0\u4EA4"), this.plan.pending.slice(0, 7), {
        checked: true,
        checkLabel: t("Include", "\u52FE\u9009"),
        onCheck: (value) => {
          this.retry = value;
          this.updateCount();
        }
      });
      this.pendingBox = checkbox;
    }
    if (selection || this.plan.outgoing.length) this.showOutgoing(el);
    if (this.plan.conflicts.length) {
      el.createEl("h3", { text: t("Conflicts", "\u51B2\u7A81\u6587\u4EF6") });
      if (!this.plan.native) el.createEl("p", { text: t(
        "Choose a version for each file. Keep both saves a local copy in Sync conflicts and puts the GitHub version at the original path.",
        "\u9010\u4E2A\u9009\u62E9\u8981\u4FDD\u7559\u7684\u7248\u672C\u3002\u9009\u300C\u4FDD\u7559\u4E24\u4EFD\u300D\u4F1A\u628A\u672C\u673A\u526F\u672C\u5B58\u5165 Sync conflicts\uFF0C\u539F\u8DEF\u5F84\u91C7\u7528 GitHub \u7248\u672C\u3002"
      ) });
      for (const change of this.plan.conflicts) this.showConflict(el, change);
    }
    this.updateCount();
  }
  updateCount() {
    if (!this.actions) return;
    if (this.plan.selection) {
      this.actions.setDesc(t("Selected", "\u5DF2\u9009") + " " + this.selected.size + " / " + this.plan.outgoing.length + (this.retry ? t(" \xB7 includes pending commit", " \xB7 \u542B\u4E0A\u6B21\u63D0\u4EA4") : ""));
      this.applyButton.setDisabled(Boolean(this.plan.pending && !this.retry && this.selected.size));
      return;
    }
    const unresolved = [...this.conflicts.values()].some((choice) => this.plan.requireResolution && choice === "later" || choice?.kind === "merge" && choice.sides.some((side) => !side));
    this.applyButton.setDisabled(unresolved);
    this.actions.setDesc(unresolved ? t("Choose how to resolve each conflict.", "\u8BF7\u4E3A\u6BCF\u5904\u51B2\u7A81\u9009\u62E9\u5904\u7406\u65B9\u5F0F\u3002") : "");
  }
  showOutgoing(el) {
    const toggles = /* @__PURE__ */ new Map();
    const cache = /* @__PURE__ */ new Map();
    const suggestions = el.createDiv();
    const refreshFigures = () => {
      suggestions.empty();
      const related = /* @__PURE__ */ new Set();
      for (const path of this.selected) {
        if (!cache.has(path)) cache.set(path, this.figures(path));
        for (const figure of cache.get(path)) if (!this.selected.has(figure)) related.add(figure);
      }
      if (!related.size) return;
      suggestions.createEl("h4", { text: t("Changed figures linked from selected notes", "\u5DF2\u9009\u7B14\u8BB0\u5F15\u7528\u7684\u6539\u52A8\u914D\u56FE") });
      for (const path of [...related].sort()) {
        new import_obsidian.Setting(suggestions).setName(path).addButton((b) => b.setButtonText(t("Include figure", "\u52FE\u9009\u914D\u56FE")).onClick(() => {
          this.selected.add(path);
          toggles.get(path).checked = true;
          refreshFigures();
          this.updateCount();
        }));
      }
    };
    const setAll = (value) => {
      this.selected.clear();
      if (this.pendingBox) {
        this.pendingBox.checked = value;
        this.retry = value;
      }
      for (const [path, toggle] of toggles) {
        if (value) this.selected.add(path);
        toggle.checked = value;
      }
      refreshFigures();
      this.updateCount();
    };
    new import_obsidian.Setting(el).setName(t("Local changes", "\u672C\u673A\u6539\u52A8")).setHeading().addButton((b) => b.setButtonText(t("Select all", "\u5168\u9009")).setDisabled(!this.plan.outgoing.length && !this.plan.pending).onClick(() => setAll(true))).addButton((b) => b.setButtonText(t("Clear selection", "\u6E05\u7A7A\u9009\u62E9")).setDisabled(!this.plan.outgoing.length && !this.plan.pending).onClick(() => setAll(false)));
    if (!this.plan.outgoing.length) el.createEl("p", { text: t("No local files to select.", "\u6CA1\u6709\u53EF\u52FE\u9009\u7684\u672C\u673A\u6539\u52A8\u3002") });
    const prefix = (this.app?.vault?.configDir || ".obsidian") + "/";
    const settings = this.plan.outgoing.filter((change) => change.path.startsWith(prefix));
    let config;
    if (settings.length) {
      config = el.createEl("details", { cls: "vbs-config" });
      const deleted = settings.filter((change) => !change.here).length;
      config.createEl("summary", { text: t("Obsidian settings", "Obsidian \u914D\u7F6E") + " \xB7 " + settings.length + (deleted ? t(" \xB7 deletions ", " \xB7 \u5220\u9664 ") + deleted : "") });
    }
    for (const change of [...this.plan.outgoing].sort((a, b) => a.path.localeCompare(b.path))) {
      const group = (change.path.startsWith(prefix) ? config : el).createDiv();
      let comparison;
      const { checkbox } = fileRow(group, change.path, editLabel(change.before, change.here), {
        checked: this.selected.has(change.path),
        checkLabel: t("Select file", "\u9009\u62E9\u6587\u4EF6"),
        open: isMarkdownNote(change.path) ? () => {
          comparison.open = !comparison.open;
        } : null,
        onCheck: (value) => {
          if (value) this.selected.add(change.path);
          else this.selected.delete(change.path);
          refreshFigures();
          this.updateCount();
        }
      });
      toggles.set(change.path, checkbox);
      comparison = this.showComparison(group, change);
    }
    if (config) el.appendChild(config);
    refreshFigures();
  }
  showConflict(el, change) {
    const group = el.createDiv();
    const model = this.plan.merges?.get(change.path);
    const canSend = this.plan.canSend && (!this.plan.allowedUploads || this.plan.allowedUploads.has(change.path));
    const sides = Array(model?.overlaps || 0).fill(null);
    let mergeControls;
    const states = t("This device", "\u672C\u673A") + " \xB7 " + editLabel(change.before, change.here) + " / GitHub \xB7 " + editLabel(change.before, change.there);
    new import_obsidian.Setting(group).setName(change.path).setDesc(states).addDropdown((input) => {
      input.addOption("later", this.plan.requireResolution ? t("Choose a resolution", "\u8BF7\u9009\u62E9\u5904\u7406\u65B9\u5F0F") : t("Decide later", "\u7A0D\u540E\u5904\u7406"));
      if (model) {
        input.addOption("merge", this.plan.requireResolution ? t("Merge paragraphs", "\u5408\u5E76\u6BB5\u843D") : t("Merge on this device", "\u5408\u5E76\u5230\u672C\u673A"));
        if (!this.plan.requireResolution && canSend) input.addOption("merge-send", t("Merge and commit", "\u5408\u5E76\u5E76\u63D0\u4EA4"));
      }
      if (!this.plan.native) input.addOption("both", t("Keep both", "\u4FDD\u7559\u4E24\u4EFD"));
      input.addOption("remote", change.there ? t("Use GitHub version", "\u91C7\u7528 GitHub \u7248\u672C") : t("Apply GitHub deletion", "\u91C7\u7528 GitHub \u7684\u5220\u9664"));
      if (this.plan.native || this.plan.requireResolution && canSend) input.addOption("local", change.here ? t("Keep this device's version", "\u4FDD\u7559\u672C\u673A\u7248\u672C") : t("Keep local deletion", "\u91C7\u7528\u672C\u673A\u7684\u5220\u9664"));
      else if (canSend) input.addOption("local", change.here ? t("Commit local version", "\u63D0\u4EA4\u672C\u673A\u7248\u672C") : t("Commit local deletion", "\u63D0\u4EA4\u672C\u673A\u7684\u5220\u9664"));
      else input.addOption("keep-local", t("Keep local change for a later commit", "\u4FDD\u7559\u672C\u673A\u6539\u52A8\uFF0C\u7A0D\u540E\u63D0\u4EA4"));
      const choose = (value) => {
        const merging = value === "merge" || value === "merge-send";
        this.conflicts.set(change.path, merging ? { kind: "merge", sides, send: value === "merge-send" || this.plan.requireResolution && canSend } : value);
        if (mergeControls) mergeControls.hidden = !merging;
        this.updateCount();
      };
      const initial = model?.overlaps === 0 ? canSend && !this.plan.requireResolution ? "merge-send" : "merge" : "later";
      input.setValue(initial).onChange(choose);
      choose(initial);
      input.selectEl.setAttribute("aria-label", t("Resolve ", "\u5904\u7406\u51B2\u7A81 ") + change.path);
    });
    if (model) {
      mergeControls = group.createDiv();
      mergeControls.hidden = model.overlaps > 0;
      if (!model.overlaps) mergeControls.createEl("p", { text: t(
        "Independent edits will be combined. You can commit the result later.",
        "\u4E24\u7AEF\u6539\u52A8\u53EF\u4EE5\u81EA\u52A8\u5408\u5E76\u3002\u5408\u5E76\u5230\u672C\u673A\u540E\uFF0C\u53EF\u5728\u4E0B\u6B21\u9884\u89C8\u65F6\u52FE\u9009\u63D0\u4EA4\u3002"
      ) });
      for (const part of model.parts.filter((item) => !item.lines)) {
        const hunk = mergeControls.createDiv();
        hunk.createEl("strong", { text: t("Overlapping edit at base line ", "\u91CD\u53E0\u4FEE\u6539\uFF0C\u5171\u540C\u7248\u672C\u7B2C ") + part.line });
        for (const [key, label] of [["base", t("Last synced", "\u4E0A\u6B21\u540C\u6B65")], ["local", t("This device", "\u672C\u673A")], ["remote", "GitHub"]]) {
          hunk.createEl("small", { text: label });
          hunk.createEl("pre", { text: part[key].length ? part[key].join("\n") : t("(no lines)", "\uFF08\u65E0\u5185\u5BB9\uFF09") });
        }
        new import_obsidian.Setting(hunk).setName(t("Keep in merged note", "\u6B64\u5904\u4FDD\u7559")).addDropdown((control) => {
          control.addOption("", t("Choose a version", "\u8BF7\u9009\u62E9")).addOption("local", t("This device", "\u672C\u673A")).addOption("remote", "GitHub").onChange((value) => {
            sides[part.index] = value || null;
            this.updateCount();
          });
        });
      }
    }
    this.showComparison(group, change);
  }
  showComparison(group, change) {
    if (this.plan.diff) {
      const details2 = group.createEl("details");
      details2.createEl("summary", { text: t("View changes", "\u67E5\u770B\u5DEE\u5F02") });
      const body2 = details2.createEl("pre", { cls: "vbs-diff" });
      details2.addEventListener("toggle", async () => {
        if (!details2.open || body2.textContent) return;
        try {
          body2.setText(await this.plan.diff(change) || t("No text changes.", "\u6CA1\u6709\u6587\u672C\u5DEE\u5F02\u3002"));
        } catch (error) {
          body2.setText(error.message);
        }
      });
      return details2;
    }
    if (!isMarkdownNote(change.path)) return;
    const details = group.createEl("details");
    details.createEl("summary", { text: t("Compare paragraphs", "\u6BD4\u8F83\u6BB5\u843D") });
    const body = details.createDiv();
    let loaded = false;
    details.addEventListener("toggle", async () => {
      if (!details.open || loaded) return;
      loaded = true;
      body.setText(t("Loading versions\u2026", "\u6B63\u5728\u8BFB\u53D6\u4E24\u4E2A\u7248\u672C\u2026"));
      try {
        const comparison = await this.compare(change);
        body.empty();
        renderComparison(body, comparison);
      } catch (error) {
        loaded = false;
        body.setText(error.message);
      }
    });
    return details;
  }
  onClose() {
    this.contentEl.empty();
    this.finish(this.result);
  }
};

// src/desktop-git.js
var pendingPrefix = "vault-branch-sync.pending-push.v1.";
function pendingSync(app, branch) {
  return app.loadLocalStorage(pendingPrefix + branch);
}
var draftsPrefix = "vault-branch-sync.receive-drafts.v1.";
var pendingReceive = (app, branch) => app.loadLocalStorage(draftsPrefix + branch);
var stopped = () => t("Sync paused. Resolve the remaining conflicts to continue.", "\u540C\u6B65\u5DF2\u6682\u505C\u3002\u5904\u7406\u5269\u4F59\u51B2\u7A81\u540E\u53EF\u7EE7\u7EED\u3002");
async function receive(app, git, branch, tip, resolve, saveTip, destination) {
  const key = draftsPrefix + branch;
  let journal = app.loadLocalStorage(key);
  const finishDrafts = async () => {
    if (!journal) return true;
    const status2 = await git.status();
    const paths = new Set(journal.paths);
    const restored = status2.staged.filter((entry) => paths.has(entry.path)).map((entry) => entry.path);
    if (restored.length) await git.setPathsStaged(false, restored);
    if (status2.conflicted.length && !await resolve(true)) return false;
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
  if (status.staged.length || status.conflicted.length) throw new Error(t("The Git index changed during sync. Review it again.", "\u540C\u6B65\u671F\u95F4\u6682\u5B58\u533A\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u3002"));
  const touched = new Set((await git.raw(["diff", "--name-only", "--no-renames", "-z", head, tip])).split("\0"));
  const added = status.unstaged.filter((entry) => entry.code === "?" && touched.has(entry.path)).map((entry) => entry.path);
  journal = { head, tip, destination, paths: status.unstaged.map((entry) => entry.path) };
  app.saveLocalStorage(key, journal);
  const park = status.unstaged.some((entry) => touched.has(entry.path));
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
async function syncStaged(app, git, message, { resolve = async () => false, apply, expected, retry = true, pushEnabled = true } = {}) {
  const { remote, ref, branch } = await git.upstream();
  const key = pendingPrefix + branch;
  let pending = app.loadLocalStorage(key);
  const urls = await git.raw(["remote", "get-url", "--push", "--all", "--", remote]);
  const destination = await blobOid(new TextEncoder().encode(urls.trimEnd()));
  const guard = async () => {
    const current = await git.upstream();
    if (current.branch !== branch || current.remote !== remote || current.ref !== ref || await git.raw(["remote", "get-url", "--push", "--all", "--", remote]) !== urls) {
      throw new Error(t("The branch or upstream changed. Review your selection.", "\u5206\u652F\u6216\u4E0A\u6E38\u5DF2\u6539\u53D8\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u6240\u9009\u6587\u4EF6\u3002"));
    }
  };
  const initial = await git.head();
  const restoring = pendingReceive(app, branch);
  if (restoring && (restoring.destination !== destination || restoring.head !== initial && restoring.tip !== initial && !await git.contains(restoring.tip, initial))) {
    throw new Error(t("The checkout changed during conflict recovery. Review your drafts in the Git workspace.", "\u6062\u590D\u51B2\u7A81\u671F\u95F4\u5DE5\u4F5C\u533A\u53D1\u751F\u4E86\u53D8\u5316\uFF0C\u8BF7\u5728 Git \u5DE5\u4F5C\u533A\u6838\u5BF9\u8349\u7A3F\u3002"));
  }
  if (pending) {
    const targetMatches = pending.remote === remote && pending.ref === ref && pending.destination === destination;
    const parents = (await git.raw(["show", "-s", "--format=%T %P", initial])).trim().split(" ");
    const checkpoint = pending.plannedTree && parents.length === 2 && parents[0] === pending.plannedTree && parents[1] === pending.sha;
    const integrated = restoring && restoring.head === pending.sha && (restoring.tip === initial || parents.length === 3 && parents[1] === pending.sha && parents[2] === restoring.tip);
    if (!targetMatches || pending.sha !== initial && !checkpoint && !integrated) {
      app.saveLocalStorage(key, null);
      throw new Error(t("The branch or upstream changed. Review the local commits in the Git workspace.", "\u5206\u652F\u6216\u4E0A\u6E38\u5DF2\u6539\u53D8\uFF0C\u8BF7\u5728 Git \u5DE5\u4F5C\u533A\u6838\u5BF9\u672C\u5730\u63D0\u4EA4\u3002"));
    }
    if (checkpoint || integrated) {
      pending = { ...pending, sha: initial };
      delete pending.plannedTree;
      app.saveLocalStorage(key, pending);
    } else if (pending.plannedTree) {
      pending = pending.previous || null;
      app.saveLocalStorage(key, pending);
    }
  }
  let tip = await git.fetchTip(remote, ref);
  await guard();
  if (await git.head() !== initial) throw new Error(t("The local branch changed during fetch.", "\u63A5\u6536\u671F\u95F4\u672C\u5730\u5206\u652F\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u540C\u6B65\u3002"));
  const merging = await git.hasRef("MERGE_HEAD");
  if (!merging && !restoring && (await git.status()).conflicted.length) {
    throw new Error(t("Finish the existing Git operation in the Git workspace.", "\u8BF7\u5148\u5728 Git \u5DE5\u4F5C\u533A\u5B8C\u6210\u5DF2\u6709\u7684\u51B2\u7A81\u5904\u7406\u3002"));
  }
  if (apply && !merging && !restoring) await apply();
  const staged = merging || restoring ? [] : (await git.status()).staged;
  if (expected && !merging && !restoring && (staged.length !== expected.size || staged.some((entry) => !expected.has(entry.path)))) {
    throw new Error(t("The index no longer matches your selection. Reopen Sync.", "\u6682\u5B58\u533A\u4E0E\u521A\u52FE\u9009\u7684\u6587\u4EF6\u4E0D\u540C\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u540C\u6B65\u9762\u677F\u3002"));
  }
  const selected = staged.length > 0;
  let paths = pending?.paths;
  let previousPaths = pending?.approved;
  if (pending && !previousPaths) {
    previousPaths = (await git.raw(["diff-tree", "--root", "-r", "-m", "--first-parent", "--no-commit-id", "--name-only", "--no-renames", "-z", pending.sha])).split("\0").filter(Boolean);
    if (await git.hasRef(pending.sha + "^1") && !await git.contains(pending.sha + "^1", tip)) paths = previousPaths;
  }
  const approved = [.../* @__PURE__ */ new Set([...previousPaths || [], ...staged.map((entry) => entry.path)])];
  const publish = selected || Boolean(retry && pending);
  if (publish && !pushEnabled) throw new Error(t("Pushing is disabled in Vault Branch Sync settings.", "Vault Branch Sync \u8BBE\u7F6E\u5DF2\u7981\u7528\u63A8\u9001\u3002"));
  const saveTip = async () => {
    if (pending || publish) {
      pending = { remote, ref, sha: await git.head(), destination, approved, ...paths ? { paths } : {} };
      app.saveLocalStorage(key, pending);
    }
  };
  if (selected) {
    if (pending && !retry) throw new Error(t("Include the pending sync commit before sending new files.", "\u8BF7\u4E00\u5E76\u52FE\u9009\u4E0A\u6B21\u5F85\u540C\u6B65\u7684\u63D0\u4EA4\uFF0C\u518D\u4E0A\u4F20\u65B0\u6587\u4EF6\u3002"));
    if (paths || !pending && !await git.contains(initial, tip)) {
      paths = [.../* @__PURE__ */ new Set([...paths || [], ...staged.map((entry) => entry.path)])];
    }
    const tree = (await git.raw(["write-tree"])).trim();
    app.saveLocalStorage(key, { remote, ref, destination, approved, paths, sha: initial, plannedTree: tree, previous: pending });
    let sha;
    try {
      sha = await git.commit(message);
    } catch (error) {
      if (await git.head() === initial) app.saveLocalStorage(key, pending || null);
      throw error;
    }
    const result = (await git.raw(["show", "-s", "--format=%T %P", sha])).trim();
    if (result !== tree + " " + initial) {
      app.saveLocalStorage(key, pending || null);
      throw new Error(t("The local commit differs from the reviewed index. Check it in the Git workspace.", "\u672C\u5730\u63D0\u4EA4\u4E0E\u6240\u9009\u7248\u672C\u4E0D\u540C\uFF0C\u8BF7\u5728 Git \u5DE5\u4F5C\u533A\u6838\u5BF9\u3002"));
    }
    await saveTip();
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!await receive(app, git, branch, tip, resolve, saveTip, destination)) return stopped();
    await guard();
    if (!publish) return t("Received updates. No files uploaded.", "\u5DF2\u63A5\u6536\u66F4\u65B0\uFF0C\u4E0A\u4F20 0 \u9879\u3002");
    const sha = await git.head();
    if (!pending || pending.sha !== sha) throw new Error(t("The local commit changed. Review it in the Git workspace.", "\u672C\u5730\u63D0\u4EA4\u5DF2\u6539\u53D8\uFF0C\u8BF7\u5728 Git \u5DE5\u4F5C\u533A\u6838\u5BF9\u3002"));
    let upload = sha;
    if (!paths && approved.length) {
      const entries = (await git.raw(["diff", "--name-only", "--no-renames", "-z", tip, sha])).split("\0").filter(Boolean);
      const checked = new Set(approved);
      if (entries.some((path) => !checked.has(path))) paths = approved;
    }
    if (paths) {
      upload = await git.selectedCommit(tip, sha, paths, message);
      if (upload !== tip && !await git.contains(upload, sha)) {
        await guard();
        if (await git.head() !== sha) throw new Error(t("The checkout changed during sync.", "\u540C\u6B65\u671F\u95F4\u5DE5\u4F5C\u533A\u5DF2\u53D8\u5316\u3002"));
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
      throw new Error(t("Local commit ", "\u672C\u5730\u63D0\u4EA4 ") + sha.slice(0, 7) + t(" was kept. Reopen Sync to retry. ", " \u5DF2\u4FDD\u7559\u3002\u91CD\u65B0\u6253\u5F00\u540C\u6B65\u9762\u677F\u53EF\u91CD\u8BD5\u3002") + error.message);
    }
    app.saveLocalStorage(key, null);
    return t("Pushed ", "\u5DF2\u63A8\u9001 ") + upload.slice(0, 7) + " \u2192 " + remote + "/" + ref.slice("refs/heads/".length);
  }
}
async function pushCurrent(app, git) {
  if ((await git.status()).conflicted.length || await git.hasRef("MERGE_HEAD")) {
    throw new Error(t("Finish the merge commit before pushing.", "\u8BF7\u5148\u5B8C\u6210\u5408\u5E76\u63D0\u4EA4\uFF0C\u518D\u63A8\u9001\u3002"));
  }
  const { branch, remote, ref } = await git.upstream();
  const sha = (await git.raw(["rev-parse", "--verify", branch])).trim();
  await git.push(remote, ref, sha);
  app.saveLocalStorage(pendingPrefix + branch, null);
  return t("Pushed ", "\u5DF2\u63A8\u9001 ") + sha.slice(0, 7) + " \u2192 " + remote + "/" + ref.slice("refs/heads/".length);
}

// node_modules/node-diff3/dist/js/diff3.mjs
function LCS(buffer1, buffer2) {
  let prefixEnd = { buffer1index: -1, buffer2index: -1, chain: null };
  const maxPrefix = Math.min(buffer1.length, buffer2.length);
  for (let p = 0; p < maxPrefix && buffer1[p] === buffer2[p]; p++) {
    prefixEnd = { buffer1index: p, buffer2index: p, chain: prefixEnd };
  }
  const prefixLength = prefixEnd.buffer1index + 1;
  const SMALL_CLASS = 16;
  const equivalenceClasses = /* @__PURE__ */ new Map();
  const largeClasses = [];
  for (let j = prefixLength; j < buffer2.length; j++) {
    const item = buffer2[j];
    const indices = equivalenceClasses.get(item);
    if (indices) {
      indices.push(j);
      if (indices.length === SMALL_CLASS + 1) {
        largeClasses.push(indices);
      }
    } else {
      equivalenceClasses.set(item, [j]);
    }
  }
  const taken = new Uint8Array(buffer2.length);
  const slotOf = new Int32Array(buffer2.length).fill(-1);
  const slotStart = /* @__PURE__ */ new Map();
  let slotCount = 0;
  for (const indices of largeClasses) {
    slotStart.set(indices, slotCount);
    for (let k = 0; k < indices.length; k++) {
      slotOf[indices[k]] = slotCount + k;
    }
    slotCount += indices.length;
  }
  let size = 1;
  while (size < slotCount)
    size <<= 1;
  const free = new Int32Array(2 * size);
  free.fill(1, size, size + slotCount);
  for (let k = size - 1; k > 0; k--) {
    free[k] = free[2 * k] + free[2 * k + 1];
  }
  function nextFreeSlot(slot) {
    if (slot >= slotCount)
      return -1;
    let k = slot + size;
    while (free[k] === 0) {
      while (k & 1)
        k >>= 1;
      if (k === 0)
        return -1;
      k++;
    }
    while (k < size) {
      k = free[2 * k] ? 2 * k : 2 * k + 1;
    }
    return k - size;
  }
  function setTaken(j, isTaken) {
    taken[j] = isTaken ? 1 : 0;
    const slot = slotOf[j];
    if (slot < 0)
      return;
    const delta = isTaken ? -1 : 1;
    for (let k = slot + size; k > 0; k >>= 1) {
      free[k] += delta;
    }
  }
  function setCandidate(r, c) {
    const old = candidates[r];
    if (old === c)
      return;
    if (old)
      setTaken(old.buffer2index, false);
    setTaken(c.buffer2index, true);
    candidates[r] = c;
  }
  const candidates = [prefixEnd];
  for (let i = prefixLength; i < buffer1.length; i++) {
    const item = buffer1[i];
    const indices = equivalenceClasses.get(item);
    if (!indices)
      continue;
    const start = indices.length > SMALL_CLASS ? slotStart.get(indices) : -1;
    let r = 0;
    let c = candidates[0];
    let k = 0;
    while (true) {
      const after = candidates[r].buffer2index;
      let lo = k;
      let hi = indices.length;
      while (lo < hi) {
        const mid = lo + hi >>> 1;
        if (indices[mid] <= after) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      if (start < 0) {
        while (lo < indices.length && taken[indices[lo]])
          lo++;
        if (lo === indices.length)
          break;
        k = lo;
      } else {
        const slot = nextFreeSlot(start + lo);
        if (slot === -1 || slot >= start + indices.length)
          break;
        k = slot - start;
      }
      const j = indices[k];
      lo = r + 1;
      hi = candidates.length;
      while (lo < hi) {
        const mid = lo + hi >>> 1;
        if (candidates[mid].buffer2index < j) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      const s = lo - 1;
      const newCandidate = { buffer1index: i, buffer2index: j, chain: candidates[s] };
      setCandidate(r, c);
      r = s + 1;
      c = newCandidate;
      if (r === candidates.length) {
        break;
      }
      k++;
    }
    setCandidate(r, c);
  }
  return candidates[candidates.length - 1];
}
function diffIndices(buffer1, buffer2) {
  const lcs = LCS(buffer1, buffer2);
  const result = [];
  let tail1 = buffer1.length;
  let tail2 = buffer2.length;
  for (let candidate = lcs; candidate !== null; candidate = candidate.chain) {
    const mismatchLength1 = tail1 - candidate.buffer1index - 1;
    const mismatchLength2 = tail2 - candidate.buffer2index - 1;
    tail1 = candidate.buffer1index;
    tail2 = candidate.buffer2index;
    if (mismatchLength1 || mismatchLength2) {
      result.push({
        buffer1: [tail1 + 1, mismatchLength1],
        buffer1Content: buffer1.slice(tail1 + 1, tail1 + 1 + mismatchLength1),
        buffer2: [tail2 + 1, mismatchLength2],
        buffer2Content: buffer2.slice(tail2 + 1, tail2 + 1 + mismatchLength2)
      });
    }
  }
  result.reverse();
  return result;
}

// src/merge.js
function edits(base, side, name) {
  return diffIndices(base, side).map(({ buffer1: [start, count], buffer2Content }) => ({ start, end: start + count, lines: buffer2Content, name }));
}
function applyEdits(base, start, end, changes) {
  const lines = [];
  let cursor = start;
  for (const edit of changes) {
    lines.push(...base.slice(cursor, edit.start), ...edit.lines);
    cursor = edit.end;
  }
  return lines.concat(base.slice(cursor, end));
}
function lineEnding(text) {
  const first = text.match(/\r\n|\r|\n/)?.[0];
  if (!first) return "";
  return /[\r\n]/.test(text.split(first).join("")) ? null : first;
}
function mergeText(baseText, localText, remoteText) {
  const [original, here, there] = [baseText, localText, remoteText].map(lineEnding);
  if ([original, here, there].includes(null)) return null;
  if (here && there && here !== there && here !== original && there !== original) return null;
  const eol = (here === original ? there : here) || there || original || "\n";
  const [base, local, remote] = [baseText, localText, remoteText].map((text) => text.split(/\r\n|\n|\r/));
  if (Math.max(base.length, local.length, remote.length) > 1e4) return null;
  const changes = [...edits(base, local, "local"), ...edits(base, remote, "remote")].sort((a, b) => a.start - b.start || a.end - b.end);
  const parts = [];
  let cursor = 0, overlaps = 0;
  for (let i = 0; i < changes.length; ) {
    const first = changes[i++];
    let end = first.end;
    const group = [first];
    while (i < changes.length && (changes[i].start < end || first.start === end && changes[i].start === end && changes[i].end === end)) {
      const next = changes[i++];
      group.push(next);
      end = Math.max(end, next.end);
    }
    if (cursor < first.start) parts.push({ lines: base.slice(cursor, first.start) });
    const left = group.filter((edit) => edit.name === "local");
    const right = group.filter((edit) => edit.name === "remote");
    const localLines = applyEdits(base, first.start, end, left);
    const remoteLines = applyEdits(base, first.start, end, right);
    if (!left.length || !right.length || localLines.length === remoteLines.length && localLines.every((line, j) => line === remoteLines[j])) {
      parts.push({ lines: left.length ? localLines : remoteLines });
    } else {
      parts.push({
        index: overlaps++,
        line: first.start + 1,
        base: base.slice(first.start, end),
        local: localLines,
        remote: remoteLines
      });
    }
    cursor = end;
  }
  if (cursor < base.length) parts.push({ lines: base.slice(cursor) });
  return { parts, overlaps, eol };
}
function mergeResult(model, sides = []) {
  return model.parts.flatMap((part) => {
    if (part.lines) return part.lines;
    const choice = sides[part.index];
    if (choice !== "local" && choice !== "remote") throw new Error("Choose a version for every overlapping edit.");
    return part[choice];
  }).join(model.eol);
}
async function prepareMerge(change, adapter, api, remoteSize) {
  if (!isMarkdownNote(change.path) || !change.before || !change.here || !change.there || remoteSize > maxPreviewBytes) return null;
  await adapter.flush?.(change.path);
  const stat = await adapter.stat(change.path);
  if (stat?.type !== "file" || stat.size > maxPreviewBytes) return null;
  const bytes = await adapter.readBinary(change.path);
  if (bytes.byteLength > maxPreviewBytes) return null;
  if (await blobOid(bytes) !== change.here) throw new Error("Edited during review. Run sync again: " + change.path);
  const decode = (value) => {
    if (value.byteLength > maxPreviewBytes) return null;
    try {
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(value);
      return text.includes("\0") || isDrawingText(text) ? null : text;
    } catch {
      return null;
    }
  };
  const local = decode(bytes);
  if (local === null) return null;
  let ancestor;
  try {
    ancestor = await api.readBlob(change.before);
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
  const base = decode(ancestor);
  if (base === null) return null;
  const remote = decode(await api.readBlob(change.there));
  if (remote === null) return null;
  const model = mergeText(base, local, remote);
  return model && { ...model, originalLocal: local };
}

// src/native-conflicts.js
async function stages(git) {
  const output = await git.raw(["ls-files", "--unmerged", "-z"]);
  const paths = /* @__PURE__ */ new Map();
  for (const record of output.split("\0")) {
    if (!record) continue;
    const match = /^(\d+) ([a-f0-9]+) ([123])\t([\s\S]+)$/.exec(record);
    if (!match) throw new Error(t("Cannot read the conflicting Git index.", "\u65E0\u6CD5\u8BFB\u53D6 Git \u51B2\u7A81\u6587\u4EF6\u3002"));
    const [, mode, oid, stage, path] = match;
    if (!paths.has(path)) paths.set(path, {});
    paths.get(path)[stage] = { mode, oid };
  }
  return paths;
}
async function fileStamp(disk, path) {
  const stat = await disk.stat(path);
  return stat ? [stat.type, stat.size, stat.mtime, stat.ctime].join("/") : null;
}
async function resolveGitConflicts(git, disk, drafts, review) {
  const entries = await stages(git);
  if (!entries.size) return true;
  const localStage = drafts ? 3 : 2, remoteStage = drafts ? 2 : 3;
  const changes = [], merges = /* @__PURE__ */ new Map(), stamps = /* @__PURE__ */ new Map(), sizes = /* @__PURE__ */ new Map();
  const size = async (oid) => {
    if (!oid) return 0;
    if (!sizes.has(oid)) sizes.set(oid, Number(await git.raw(["cat-file", "-s", oid])));
    return sizes.get(oid);
  };
  const immutable = (change) => ({
    stat: async () => change.here ? { type: "file", size: await size(change.here) } : null,
    readBinary: () => git.readBlob(change.here)
  });
  for (const [path, row] of entries) {
    const change = { path, before: row[1]?.oid, here: row[localStage]?.oid, there: row[remoteStage]?.oid };
    changes.push(change);
    stamps.set(path, await fileStamp(disk, path));
    if (Object.values(row).every((entry) => /^100(644|755)$/.test(entry.mode) && entry.oid.length === 40)) {
      const model = await prepareMerge(change, immutable(change), git, await size(change.there));
      if (model) merges.set(path, model);
    }
  }
  const decisions = /* @__PURE__ */ new Map(), overlaps = changes.filter((change) => merges.get(change.path)?.overlaps !== 0);
  for (const change of changes) if (merges.get(change.path)?.overlaps === 0) decisions.set(change.path, { kind: "merge" });
  if (overlaps.length) {
    const response = await review(
      {
        native: true,
        requireResolution: true,
        canSend: !drafts,
        incoming: [],
        outgoing: [],
        conflicts: overlaps,
        merges
      },
      async (change) => compareNote(change, immutable(change), git, await size(change.there))
    );
    if (!response) return false;
    for (const [path, choice] of response.conflicts) decisions.set(path, choice);
  }
  const fresh = await stages(git);
  if (JSON.stringify([...fresh]) !== JSON.stringify([...entries])) throw new Error(t("The Git conflicts changed. Reopen sync.", "Git \u51B2\u7A81\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u540C\u6B65\u9762\u677F\u3002"));
  for (const change of changes) {
    const { path } = change, choice = decisions.get(path);
    if (!choice || choice === "later") return false;
    if (await fileStamp(disk, path) !== stamps.get(path)) throw new Error(t("Edited during conflict review: ", "\u5904\u7406\u51B2\u7A81\u671F\u95F4\u6587\u4EF6\u88AB\u7F16\u8F91\uFF1A") + path);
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

// src/selection.js
function reviewSelection(show) {
  let approved;
  return async (plan) => {
    const files = plan.canSend ? [...plan.outgoing, ...plan.conflicts] : [];
    if (!approved || files.some((file) => approved.has(file.path) && approved.get(file.path) !== file.here)) {
      const choice = await show({ ...plan, selection: true, outgoing: files, conflicts: [] });
      if (!choice) return null;
      approved = new Map(files.filter((file) => choice.selected.has(file.path)).map((file) => [file.path, file.here]));
    }
    const selected = new Set(files.filter((file) => approved.has(file.path)).map((file) => file.path));
    const conflicts2 = /* @__PURE__ */ new Map(), overlaps = [];
    for (const change of plan.conflicts) {
      if (plan.merges.get(change.path)?.overlaps === 0) {
        conflicts2.set(change.path, { kind: "merge", send: selected.has(change.path) });
      } else overlaps.push(change);
    }
    if (overlaps.length) {
      const choice = await show({
        ...plan,
        selection: false,
        requireResolution: true,
        allowedUploads: selected,
        incoming: [],
        outgoing: [],
        conflicts: overlaps
      });
      if (!choice) return null;
      for (const { path } of overlaps) {
        let value = choice.conflicts.get(path);
        if (!value || value === "later") return null;
        if (!selected.has(path)) {
          if (value === "local") value = "keep-local";
          if (value.send) value = { ...value, send: false };
        }
        conflicts2.set(path, value);
      }
    }
    return { selected, conflicts: conflicts2 };
  };
}

// src/native-git.js
var conflicts = /* @__PURE__ */ new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);
var previewLimit = 1024 * 1024;
function vaultPath(path) {
  if (typeof path !== "string" || !path || path.includes("\0") || /^(?:\/|[a-z]:[\\/])/i.test(path) || path.split(/[\\/]/).some((part) => part === ".." || part.toLowerCase() === ".git")) {
    throw new Error(t("Invalid vault path.", "\u65E0\u6548\u7684\u7B14\u8BB0\u5E93\u8DEF\u5F84\u3002"));
  }
  return path;
}
function patchHunks(patch) {
  const start = patch.search(/^@@ /m);
  if (start < 0 || /^(?:new file mode|deleted file mode|old mode|new mode) /m.test(patch.slice(0, start)) || patch.includes("\uFFFD") || patch.includes("\0")) return [];
  return patch.slice(start).split(/(?=^@@ )/m).map((body) => ({ body, patch: patch.slice(0, start) + body }));
}
async function stamp(adapter, path) {
  const stat = await adapter.stat(path);
  return stat ? [stat.type, stat.size, stat.mtime, stat.ctime].join("/") : null;
}
var VaultGit = class {
  constructor(root) {
    this.root = root;
  }
  raw(args, options = {}) {
    const { execFile } = require("child_process");
    return new Promise((resolve, reject) => {
      const proc = execFile("git", ["--no-pager", "--literal-pathspecs", ...args], {
        cwd: this.root,
        windowsHide: true,
        timeout: 12e4,
        encoding: options.binary ? "buffer" : "utf8",
        maxBuffer: options.limit || 16 * 1024 * 1024,
        env: { ...process.env, ...options.index ? { GIT_INDEX_FILE: options.index } : {}, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0", GIT_MERGE_AUTOEDIT: "no" }
      }, (err, stdout, stderr) => {
        if (!err || err.code === options.allowedCode && options.allowedCode !== void 0) return resolve(stdout);
        let message = String(stderr || "").trim().replace(/(https?:\/\/)[^/\s@]+@/gi, "$1");
        if (err.code === "ENOENT") message = t("Install Git and reopen Obsidian.", "\u8BF7\u5148\u5B89\u88C5\u7CFB\u7EDF Git\uFF0C\u518D\u6253\u5F00 Obsidian\u3002");
        if (err.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") message = t("Too large to display. You can still stage the whole file.", "\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u663E\u793A\u3002\u4ECD\u53EF\u6682\u5B58\u6574\u4E2A\u6587\u4EF6\u3002");
        const problem = new Error(message.slice(-1500) || t("Git did not complete this operation.", "Git \u672A\u80FD\u5B8C\u6210\u64CD\u4F5C\u3002"));
        problem.code = err.code;
        reject(problem);
      });
      proc.stdin.on("error", () => {
      });
      proc.stdin.end(options.input);
    });
  }
  async verifyRoot() {
    const prefix = await this.raw(["rev-parse", "--show-prefix"]);
    const inside = await this.raw(["rev-parse", "--is-inside-work-tree"]);
    if (prefix.replace(/\r?\n$/, "") !== "" || inside.trim() !== "true") {
      throw new Error(t("Open the root of a Git checkout as the vault.", "\u8BF7\u628A Git \u5DE5\u4F5C\u533A\u7684\u6839\u76EE\u5F55\u4F5C\u4E3A\u7B14\u8BB0\u5E93\u6253\u5F00\u3002"));
    }
  }
  async status() {
    const output = await this.raw(["status", "--porcelain=v1", "-z", "--branch", "--no-renames", "--untracked-files=all"]);
    const result = { branch: "", staged: [], unstaged: [], conflicted: [] };
    for (const line of output.split("\0")) {
      if (!line) continue;
      if (line.startsWith("## ")) {
        result.branch = line.slice(3);
        continue;
      }
      const xy = line.slice(0, 2), path = line.slice(3);
      if (conflicts.has(xy)) result.conflicted.push({ path, code: xy });
      else {
        if (xy[0] !== " " && xy[0] !== "?") result.staged.push({ path, code: xy[0] });
        if (xy[1] !== " ") result.unstaged.push({ path, code: xy[1] });
      }
    }
    return result;
  }
  async hasRef(ref) {
    try {
      await this.raw(["rev-parse", "--verify", "--quiet", ref]);
      return true;
    } catch (error) {
      if (error.code === 1) return false;
      throw error;
    }
  }
  stage(path) {
    return this.raw(["add", "-A", "--", vaultPath(path)]);
  }
  async unstage(path) {
    vaultPath(path);
    if (await this.hasRef("HEAD")) return this.raw(["restore", "--staged", "--", path]);
    return this.raw(["rm", "--cached", "-f", "--", path]);
  }
  async setAllStaged(staged, reviewed) {
    if (!reviewed.length) return;
    const group = staged ? "unstaged" : "staged";
    const current = (await this.status())[group];
    const paths = new Map(reviewed.map((entry) => [vaultPath(entry.path), entry.code]));
    if (paths.size !== current.length || current.some((entry) => paths.get(entry.path) !== entry.code)) {
      throw new Error(t("The file list changed. Review the refreshed list and try again.", "\u6587\u4EF6\u5217\u8868\u5DF2\u53D8\u5316\uFF0C\u8BF7\u6838\u5BF9\u5237\u65B0\u540E\u7684\u5217\u8868\u518D\u64CD\u4F5C\u3002"));
    }
    return this.setPathsStaged(staged, [...paths.keys()]);
  }
  async setPathsStaged(staged, paths) {
    if (!paths.length) return;
    const input = paths.map(vaultPath).join("\0") + "\0";
    let args = ["add", "-A"];
    if (!staged) args = await this.hasRef("HEAD") ? ["restore", "--staged"] : ["rm", "--cached", "-f"];
    await this.raw([...args, "--pathspec-from-file=-", "--pathspec-file-nul"], { input });
  }
  async diff(path, group, code) {
    vaultPath(path);
    const args = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--submodule=short"];
    if (group === "unstaged" && code === "?") {
      return this.raw([...args, "--no-index", "--", "/dev/null", path], { allowedCode: 1, limit: previewLimit });
    }
    if (group === "staged") args.push("--cached");
    return this.raw([...args, "--", path], { limit: previewLimit });
  }
  async applyHunk(path, group, reviewed, which) {
    const current = await this.diff(path, group);
    const hunk = current === reviewed && patchHunks(current)[which];
    if (!hunk) throw new Error(t("This diff changed. Review it again.", "\u8FD9\u4EFD\u5DEE\u5F02\u5DF2\u7ECF\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u67E5\u770B\u3002"));
    const args = ["apply", "--cached", "--whitespace=nowarn"];
    if (group === "staged") args.push("--reverse");
    await this.raw([...args, "-"], { input: hunk.patch });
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
      throw new Error(t("Set an upstream remote branch before syncing.", "\u8BF7\u5148\u7ED9\u5F53\u524D Git \u5206\u652F\u8BBE\u7F6E\u8FDC\u7AEF\u8DDF\u8E2A\u5206\u652F\u3002"));
    }
    return { branch, remote, ref };
  }
  async fetchTip(remote, ref) {
    const fetched = "refs/vault-branch-sync/fetch/" + crypto.randomUUID();
    await this.raw(["fetch", "--no-tags", "--no-write-fetch-head", "--no-recurse-submodules", "--", remote, ref + ":" + fetched]);
    const tip = (await this.raw(["rev-parse", "--verify", fetched + "^{commit}"])).trim();
    await this.raw(["update-ref", "-d", fetched, tip]);
    return tip;
  }
  async contains(ancestor, tip) {
    try {
      await this.raw(["merge-base", "--is-ancestor", ancestor, tip]);
      return true;
    } catch (error) {
      if (error.code === 1) return false;
      throw error;
    }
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
      entries += mode + " " + oid + "	" + path + "\0";
    }
    if (!entries) return tip;
    const dir = (await this.raw(["rev-parse", "--absolute-git-dir"])).trimEnd();
    const index = dir + "/vault-branch-sync-index-" + crypto.randomUUID();
    try {
      await this.raw(["read-tree", tip], { index });
      await this.raw(["update-index", "-z", "--index-info"], { index, input: entries });
      const tree = (await this.raw(["write-tree"], { index })).trim();
      const changed = (await this.raw(["diff-tree", "--no-commit-id", "-r", "--name-only", "--no-renames", "-z", tip, tree])).split("\0").filter(Boolean);
      if (changed.some((path) => !allowed.has(path))) {
        throw new Error(t("This file replaces a directory. Select the affected paths together.", "\u6587\u4EF6\u4E0E\u76EE\u5F55\u4E92\u76F8\u66FF\u6362\uFF0C\u8BF7\u4E00\u8D77\u52FE\u9009\u53D7\u5F71\u54CD\u7684\u8DEF\u5F84\u3002"));
      }
      return (await this.raw(["commit-tree", tree, "-p", tip, "-m", message])).trim();
    } finally {
      await require("fs").promises.rm(index, { force: true });
    }
  }
  async selection(adapter) {
    const status = await this.status();
    const branch = (await this.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
    const head = await this.head(), merging = await this.hasRef("MERGE_HEAD");
    if (merging || status.conflicted.length) return { branch, head, resolving: true, outgoing: [], selected: [] };
    const index = (await this.raw(["write-tree"])).trim();
    const rows = /* @__PURE__ */ new Map();
    for (const [group, entries] of [["staged", status.staged], ["unstaged", status.unstaged]]) {
      for (const entry of entries) {
        if (rows.has(entry.path)) continue;
        const { path, code } = entry;
        rows.set(path, { path, group, code, before: code !== "?" && code !== "A", here: code !== "D" });
      }
    }
    const outgoing = [...rows.values()];
    if (adapter.stat) for (const row of outgoing) {
      if (row.group === "unstaged") row.stamp = await stamp(adapter, row.path);
    }
    return { head, branch, index, outgoing, selected: status.staged.map((row) => row.path) };
  }
  async applySelection(plan, selected, adapter) {
    const stale = () => new Error(t("The selected files or Git index changed. Reopen the sync panel to review.", "\u6240\u9009\u6587\u4EF6\u6216\u6682\u5B58\u533A\u53D1\u751F\u4E86\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u540C\u6B65\u9762\u677F\u6838\u5BF9\u3002"));
    const branch = (await this.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
    if (branch !== plan.branch || await this.head() !== plan.head || (await this.raw(["write-tree"])).trim() !== plan.index) throw stale();
    const add = [], remove = [];
    const current = new Map((await this.status()).unstaged.map((row) => [row.path, row.code]));
    for (const row of plan.outgoing) {
      if (row.group === "staged" && !selected.has(row.path)) remove.push(row.path);
      if (row.group !== "unstaged" || !selected.has(row.path)) continue;
      if (current.get(row.path) !== row.code || adapter.stat && row.stamp !== await stamp(adapter, row.path)) throw stale();
      add.push(row.path);
    }
    await this.setPathsStaged(false, remove);
    await this.setPathsStaged(true, add);
  }
  pull(fastForwardOnly = false) {
    return this.raw(["pull", "--no-rebase", "--no-autostash", "--no-edit", ...fastForwardOnly ? ["--ff-only"] : []]);
  }
  push(remote, ref, sha) {
    return this.raw(["push", "--no-follow-tags", "--recurse-submodules=no", remote, sha + ":" + ref]);
  }
  async head() {
    return await this.hasRef("HEAD") ? (await this.raw(["rev-parse", "HEAD"])).trim() : null;
  }
  async noteHistory(path, head, page) {
    const log = await this.raw(["log", "-z", "--format=%H%x00%aI%x00%s", "--skip=" + (page - 1) * 20, "-n", "20", head, "--", vaultPath(path)]);
    const values = log.split("\0"), rows = [];
    for (let i = 0; i + 2 < values.length; i += 3) rows.push({ sha: values[i], date: values[i + 1], message: values[i + 2] });
    return rows;
  }
  async noteRevision(path, sha) {
    const entry = await this.raw(["ls-tree", "-l", "-z", sha, "--", vaultPath(path)]);
    const match = /^(100644|100755) blob ([a-f\d]+)\s+(\d+)\t/.exec(entry);
    if (entry && !match) throw new Error(t("This revision is not a regular file.", "\u8FD9\u4E2A\u7248\u672C\u7684\u8DEF\u5F84\u4E0D\u662F\u666E\u901A\u6587\u4EF6\u3002"));
    return match ? { sha: match[2], size: Number(match[3]) } : null;
  }
  async readBlob(sha) {
    const bytes = await this.raw(["cat-file", "blob", sha], { binary: true, limit: 100 * 1024 * 1024 });
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  }
};

// src/changes-view.js
var import_obsidian2 = require("obsidian");
var changesViewType = "vault-branch-sync-changes";
function action(parent2, title, callback) {
  const button = parent2.createEl("button", { text: title, attr: { type: "button", "aria-label": title } });
  button.addEventListener("click", callback);
  return button;
}
var ChangesView = class extends import_obsidian2.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.request = 0;
    this.openConfig = /* @__PURE__ */ new Set();
  }
  getViewType() {
    return changesViewType;
  }
  getDisplayText() {
    return t("Git workspace", "Git \u5DE5\u4F5C\u533A");
  }
  getIcon() {
    return "git-pull-request";
  }
  async onOpen() {
    this.contentEl.addClass("vbs-changes");
    this.panel = this.contentEl.createEl("fieldset", { cls: "vbs-panel" });
    this.panel.setAttribute("aria-label", this.getDisplayText());
    const bar = this.panel.createDiv({ cls: "vbs-actions" });
    action(bar, receiveLabel(), () => this.plugin.run(false));
    this.upload = action(bar, syncLabel(), () => this.plugin.openChanges());
    this.upload.addClass("mod-cta");
    this.upload.disabled = true;
    const more = this.panel.createEl("details", { cls: "vbs-more" });
    more.createEl("summary", { text: t("More Git actions", "\u66F4\u591A Git \u64CD\u4F5C") });
    const extras = more.createDiv({ cls: "vbs-actions" });
    action(extras, t("Commit locally", "\u4EC5\u63D0\u4EA4\u5230\u672C\u673A"), () => this.plugin.perform("commit"));
    action(extras, t("Push local commits", "\u63A8\u9001\u5DF2\u6709\u63D0\u4EA4"), () => this.plugin.perform("push"));
    action(extras, t("Refresh", "\u5237\u65B0"), () => this.refresh());
    this.branch = this.panel.createDiv({ cls: "vbs-branch" });
    const bulk = this.panel.createDiv({ cls: "vbs-actions vbs-bulk" });
    this.stageAll = action(bulk, t("Stage all", "\u5168\u90E8\u6682\u5B58"), () => this.plugin.perform("stage-all", this.status.unstaged));
    this.unstageAll = action(bulk, t("Unstage all", "\u53D6\u6D88\u5168\u90E8\u6682\u5B58"), () => this.plugin.perform("unstage-all", this.status.staged));
    this.stageAll.title = t("Select all listed changes, including settings and deletions, for the next upload.", "\u9009\u4E2D\u5217\u8868\u91CC\u7684\u6240\u6709\u6539\u52A8\uFF0C\u5305\u62EC\u914D\u7F6E\u548C\u5220\u9664\u9879\u3002\u4E0A\u4F20\u524D\u53EF\u4EE5\u53D6\u6D88\u6682\u5B58\u3002");
    this.stageAll.disabled = this.unstageAll.disabled = true;
    this.list = this.panel.createDiv();
    this.detail = this.panel.createDiv({ cls: "vbs-detail" });
    const win = this.contentEl.ownerDocument.defaultView;
    const schedule = () => {
      win.clearTimeout(this.timer);
      this.timer = win.setTimeout(() => this.refresh(), 220);
    };
    for (const event of ["modify", "create", "delete", "rename"]) this.registerEvent(this.app.vault.on(event, schedule));
    this.registerDomEvent(win, "focus", schedule);
    this.register(() => win.clearTimeout(this.timer));
    await this.refresh();
  }
  async onClose() {
    this.request++;
    this.list = null;
  }
  select(path, group) {
    this.selection = { path, group };
    if (path.startsWith(this.app.vault.configDir + "/")) this.openConfig.add(group);
    return this.refresh();
  }
  setBusy(value) {
    if (this.panel) this.panel.disabled = value;
  }
  renderGroup(group, title, entries) {
    if (!entries.length) return;
    this.list.createEl("h4", { text: title + " \xB7 " + entries.length });
    const prefix = this.app.vault.configDir + "/";
    const config = entries.filter((entry) => entry.path.startsWith(prefix));
    for (const entry of entries) if (!entry.path.startsWith(prefix)) this.renderEntry(this.list, group, entry);
    if (!config.length) return;
    const details = this.list.createEl("details", { cls: "vbs-config" });
    const deletes = config.filter((entry) => entry.code === "D").length;
    const count = t("Obsidian settings", "Obsidian \u914D\u7F6E") + " \xB7 " + config.length;
    details.createEl("summary", { text: count + (deletes ? t(" \xB7 deletions ", " \xB7 \u5220\u9664 ") + deletes : "") });
    details.open = this.openConfig.has(group);
    details.addEventListener("toggle", () => {
      if (!details.isConnected) return;
      if (details.open) this.openConfig.add(group);
      else this.openConfig.delete(group);
    });
    for (const entry of config) this.renderEntry(details, group, entry);
  }
  renderEntry(parent2, group, entry) {
    const { path, code } = entry;
    const staged = group === "staged", conflict = group === "conflicted";
    const names = { "?": t("New", "\u65B0\u589E"), A: t("New", "\u65B0\u589E"), M: t("Modified", "\u4FEE\u6539"), D: t("Deleted", "\u5220\u9664"), T: t("Type changed", "\u7C7B\u578B\u53D8\u66F4") };
    const label = staged ? t("Unstage file", "\u53D6\u6D88\u6682\u5B58") : t("Stage file", "\u6682\u5B58\u6587\u4EF6");
    const { row } = fileRow(parent2, path, conflict ? t("Conflict", "\u51B2\u7A81") : names[code] || code, {
      checked: staged,
      checkLabel: label,
      open: () => {
        if (this.selection?.path === path && this.selection.group === group) {
          this.selection = null;
          return this.refresh();
        }
        return this.select(path, group);
      },
      onCheck: conflict ? null : () => this.plugin.perform(staged ? "unstage" : "stage", path)
    });
    if (conflict) action(row, t("Mark resolved", "\u6807\u8BB0\u5DF2\u89E3\u51B3"), () => this.plugin.perform("stage", path));
    if (this.selection?.path === path && this.selection.group === group) {
      row.addClass("is-selected");
      row.after(this.detail);
    }
  }
  async refresh() {
    if (!this.list) return;
    const request = ++this.request;
    const plugin = this.plugin;
    if (!plugin.usesDesktopGit()) {
      this.stageAll.disabled = this.unstageAll.disabled = this.upload.disabled = true;
      this.branch.setText(t("Enable the desktop checkout in settings to review the Git index.", "\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u542F\u7528\u672C\u5730 Git \u5DE5\u4F5C\u533A\u3002"));
      this.list.empty();
      this.detail.empty();
      return;
    }
    try {
      const repo = await plugin.desktop();
      const status = await repo.status();
      if (request !== this.request) return;
      const count = status.staged.length;
      this.status = status;
      this.stageAll.disabled = !status.unstaged.length;
      this.unstageAll.disabled = !count;
      this.upload.disabled = false;
      this.branch.setText(status.branch.replace("...", " \u2192 "));
      this.panel.appendChild(this.detail);
      this.list.empty();
      this.detail.empty();
      this.renderGroup("conflicted", t("Conflicts", "\u51B2\u7A81"), status.conflicted);
      this.renderGroup("unstaged", t("Not staged", "\u672A\u6682\u5B58"), status.unstaged);
      this.renderGroup("staged", t("Staged", "\u5DF2\u6682\u5B58"), status.staged);
      const selected = this.selection && status[this.selection.group].find((entry) => entry.path === this.selection.path);
      if (!status.staged.length && !status.unstaged.length && !status.conflicted.length) {
        this.list.createEl("p", { text: t("Working tree clean.", "\u5DE5\u4F5C\u533A\u5E72\u51C0\u3002") });
      }
      if (!selected) return;
      const { group } = this.selection;
      const patch = await repo.diff(selected.path, group, selected.code);
      if (request !== this.request) return;
      this.detail.createEl("h4", { text: selected.path });
      if (group === "conflicted") {
        const file = this.app.vault.getFileByPath(selected.path);
        if (file) action(this.detail, t("Open to resolve conflict", "\u6253\u5F00\u6587\u4EF6\u5904\u7406\u51B2\u7A81"), () => this.app.workspace.getLeaf("tab").openFile(file));
      }
      const hunks = group === "conflicted" || selected.code === "?" ? [] : patchHunks(patch);
      let remainingLines = 1600;
      const display = (text) => {
        const lines = text.trimEnd().split("\n");
        const pre = this.detail.createEl("pre", { cls: "vbs-diff" });
        for (const line of lines.slice(0, remainingLines)) {
          const cls = line.startsWith("@@") ? "vbs-range" : line.startsWith("+") ? "vbs-add" : line.startsWith("-") ? "vbs-remove" : "";
          pre.createSpan({ cls, text: line + "\n" });
        }
        remainingLines -= lines.length;
      };
      if (!hunks.length) display(patch || t("No text diff available.", "\u6CA1\u6709\u53EF\u663E\u793A\u7684\u6587\u672C\u5DEE\u5F02\u3002"));
      for (const [index, hunk] of hunks.entries()) {
        if (remainingLines <= 0) {
          remainingLines = -1;
          break;
        }
        if (hunk.body.trimEnd().split("\n").length <= remainingLines) action(
          this.detail,
          group === "staged" ? t("Unstage hunk", "\u53D6\u6D88\u6682\u5B58\u8FD9\u6BB5") : t("Stage hunk", "\u6682\u5B58\u8FD9\u6BB5"),
          () => plugin.perform("hunk", selected.path, group, patch, index)
        );
        display(hunk.body);
      }
      if (remainingLines < 0) this.detail.createEl("p", { text: t("Showing the first 1,600 lines. You can stage the entire file from the list.", "\u5DF2\u663E\u793A\u524D 1,600 \u884C\uFF0C\u53EF\u5728\u5217\u8868\u4E2D\u6682\u5B58\u6574\u4E2A\u6587\u4EF6\u3002") });
    } catch (error) {
      if (request === this.request) {
        this.detail.empty();
        this.detail.createEl("p", { text: error.message });
      }
    }
  }
};

// src/attachments.js
var picture = /\.(?:svg|png|jpe?g|webp|gif|bmp|avif|heic|tiff?)$/i;
function relatedFigures(note, eligible, metadata, resolve, isDrawing) {
  if (!isMarkdownNote(note) || isDrawing(note) || !metadata) return [];
  const related = /* @__PURE__ */ new Set();
  const add = (path) => {
    if (eligible.has(path)) related.add(path);
  };
  for (const { link } of [...metadata.embeds || [], ...metadata.links || []]) {
    const path = resolve(link, note);
    if (!path) continue;
    if (isDrawing(path)) {
      add(path);
      const stem = path.replace(/\.md$/i, "");
      for (const name of /* @__PURE__ */ new Set([stem, stem.replace(/\.excalidraw$/i, "")])) {
        for (const ending of [".svg", ".dark.svg", ".light.svg", ".png"]) add(name + ending);
      }
    } else if (picture.test(path)) {
      add(path);
      const stem = path.replace(/(?:\.(?:dark|light))?\.[^.]+$/i, "");
      for (const candidate of [stem + ".md", stem + ".excalidraw.md", stem + ".excalidraw"]) {
        if (eligible.has(candidate) && isDrawing(candidate)) add(candidate);
      }
    }
  }
  return [...related].sort();
}

// src/history-modal.js
var import_obsidian3 = require("obsidian");

// src/history.js
async function restoreCopy(vault, originalPath, commit, bytes) {
  if (!validOid(commit) || !/\.md$/i.test(originalPath)) throw new Error("Invalid Markdown revision.");
  const stem = originalPath.slice(0, -3) + " (history " + commit.slice(0, 12);
  for (let n = 1; ; n++) {
    const path = stem + (n > 1 ? "-" + n : "") + ").md";
    if (await vault.adapter.exists(path)) continue;
    try {
      return await vault.createBinary(path, bytes);
    } catch (error) {
      if (!await vault.adapter.exists(path)) throw error;
    }
  }
}

// src/history-modal.js
var NoteHistory = class extends import_obsidian3.Modal {
  constructor(app, file, api, title = t("GitHub note history", "\u5355\u7BC7 GitHub \u5386\u53F2")) {
    super(app);
    this.path = file.path;
    this.api = api;
    this.historyTitle = title;
    this.previewRequest = 0;
    this.page = 0;
  }
  onOpen() {
    this.historyOpen = true;
    this.setTitle(this.historyTitle);
    this.contentEl.createEl("p", { text: this.path });
    this.list = this.contentEl.createDiv();
    this.more = this.contentEl.createEl("button", { text: t("Load older versions", "\u52A0\u8F7D\u66F4\u65E9\u7684\u7248\u672C") });
    this.more.addEventListener("click", () => void this.nextPage());
    this.detail = this.contentEl.createDiv();
    void this.nextPage();
  }
  async nextPage() {
    this.more.disabled = true;
    try {
      if (!this.head) {
        await this.api.repository?.();
        this.head = await this.api.head();
      }
      const rows = this.head ? await this.api.noteHistory(this.path, this.head, this.page + 1) : [];
      if (!this.historyOpen) return;
      if (!this.page && !rows.length) this.list.setText(t("No commits for this path on this branch.", "\u6B64\u5206\u652F\u8FD8\u6CA1\u6709\u8FD9\u4E2A\u8DEF\u5F84\u7684\u63D0\u4EA4\u3002"));
      this.page++;
      for (const revision of rows) {
        new import_obsidian3.Setting(this.list).setName(revision.message).setDesc(revision.date.slice(0, 10) + " \xB7 " + revision.sha.slice(0, 12)).addButton((button) => button.setButtonText(t("Preview", "\u9884\u89C8")).onClick(() => void this.preview(revision)));
      }
      this.more.hidden = rows.length < 20;
    } catch (error) {
      if (this.historyOpen) new import_obsidian3.Notice(error.message, 8e3);
    } finally {
      this.more.disabled = false;
    }
  }
  async preview(revision) {
    const request = ++this.previewRequest;
    this.detail.setText(t("Loading revision\u2026", "\u6B63\u5728\u8BFB\u53D6\u5386\u53F2\u7248\u672C\u2026"));
    try {
      const item = await this.api.noteRevision(this.path, revision.sha);
      if (!this.historyOpen || request !== this.previewRequest) return;
      if (!item) {
        this.detail.setText(t("The note is absent in this commit. Choose an earlier version.", "\u8BE5\u63D0\u4EA4\u4E2D\u6CA1\u6709\u6B64\u6587\u4EF6\uFF0C\u53EF\u9009\u62E9\u66F4\u65E9\u7684\u7248\u672C\u3002"));
        return;
      }
      let bytes;
      if (item.size <= maxPreviewBytes) bytes = await this.api.readBlob(item.sha);
      if (!this.historyOpen || request !== this.previewRequest) return;
      this.detail.empty();
      this.detail.createEl("h4", { text: revision.message + " \xB7 " + revision.sha.slice(0, 12) });
      if (bytes) {
        const text = new TextDecoder().decode(bytes);
        this.detail.createEl("pre", { text: text.slice(0, 24e3) + (text.length > 24e3 ? "\n\u2026" : "") });
      } else this.detail.createEl("p", { text: t(
        "This revision is too large to preview. The copy will include the entire file.",
        "\u6B64\u7248\u672C\u8F83\u5927\uFF0C\u6062\u590D\u7684\u526F\u672C\u4F1A\u5305\u542B\u5B8C\u6574\u6587\u4EF6\u3002"
      ) });
      new import_obsidian3.Setting(this.detail).setDesc(t("Create a separate file beside the current note.", "\u5728\u5F53\u524D\u7B14\u8BB0\u65C1\u65B0\u5EFA\u4E00\u4EFD\u526F\u672C\u3002")).addButton((button) => button.setButtonText(t("Restore as a copy", "\u6062\u590D\u4E3A\u526F\u672C")).setCta().onClick(async () => {
        button.setDisabled(true);
        try {
          const data = bytes || await this.api.readBlob(item.sha);
          if (!this.historyOpen || request !== this.previewRequest) return;
          const copy = await restoreCopy(this.app.vault, this.path, revision.sha, data);
          if (!this.historyOpen) return;
          this.close();
          new import_obsidian3.Notice(t("Restored copy: ", "\u5DF2\u6062\u590D\u526F\u672C ") + copy.path);
          await this.app.workspace.getLeaf("tab").openFile(copy);
        } catch (error) {
          if (this.historyOpen) {
            button.setDisabled(false);
            new import_obsidian3.Notice(error.message, 8e3);
          }
        }
      }));
      this.detail.scrollIntoView({ block: "nearest" });
    } catch (error) {
      if (this.historyOpen && request === this.previewRequest) this.detail.setText(error.message);
    }
  }
  onClose() {
    this.historyOpen = false;
    this.previewRequest++;
    this.contentEl.empty();
  }
};

// src/engine.js
var import_ignore = __toESM(require_ignore(), 1);

// src/target.js
function repositoryName(value) {
  let name = value.trim();
  if (name.startsWith("https://github.com/")) {
    name = name.slice("https://github.com/".length).replace(/\/$/, "").replace(/\.git$/, "");
  }
  const parts = name.split("/");
  if (parts.length !== 2 || !/^[\w-]+$/.test(parts[0]) || !/^[\w.-]+$/.test(parts[1]) || [".", ".."].includes(parts[1])) {
    throw new Error("Enter a GitHub repository as owner/name.");
  }
  return parts.join("/");
}
function branchName(value) {
  const branch = value.trim();
  if (!branch || branch === "@" || branch === "HEAD" || branch.startsWith("-") || branch.endsWith(".") || /[\x00-\x20\x7f~^:?*[\]\\]/.test(branch) || branch.includes("@{") || branch.includes("..") || branch.split("/").some((part) => !part || part.startsWith(".") || part.endsWith(".lock"))) {
    throw new Error("Enter a valid Git branch name.");
  }
  return branch;
}
function sameTarget(left, right) {
  return left?.repository?.toLowerCase() === right?.repository?.toLowerCase() && left?.branch === right?.branch;
}
var portableSettings = /* @__PURE__ */ new Set([
  "app.json",
  "appearance.json",
  "backlink.json",
  "bookmarks.json",
  "daily-notes.json",
  "graph.json",
  "hotkeys.json",
  "templates.json",
  "types.json"
]);
function fileScope(settings = false, configDir = ".obsidian") {
  function allowed(path, folder = false) {
    if (typeof path !== "string" || !path || /[\\\x00-\x1f\x7f]/.test(path) || /^[A-Za-z]:/.test(path)) return false;
    const parts = path.split("/");
    if (parts.some((p) => !p || p === "." || p === "..")) return false;
    if (parts[0] !== configDir) return !parts.some((p) => p.startsWith("."));
    if (!settings || parts.slice(1).some((p) => p.startsWith("."))) return false;
    if (parts.length === 1) return folder;
    if (parts.length === 2 && portableSettings.has(parts[1])) return !folder;
    if (parts[1] === "snippets") return folder ? parts.length === 2 : parts.length === 3 && path.endsWith(".css");
    if (parts[1] === "themes") return folder ? parts.length <= 3 : parts.length === 4 && ["manifest.json", "theme.css", "LICENSE"].includes(parts[3]);
    return false;
  }
  return { settings, configDir, allowed };
}

// src/engine.js
function fromState(state, target, scope) {
  if (!state || state.version !== 1 || !sameTarget(state, target) || state.settings !== scope.settings || state.configDir !== scope.configDir || !Array.isArray(state.files)) return null;
  if (!state.files.every((pair) => Array.isArray(pair) && pair.length === 2 && scope.allowed(pair[0]) && validOid(pair[1]))) return null;
  return new Map(state.files);
}
function parent(path) {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}
function prefixes(paths) {
  const dirs = /* @__PURE__ */ new Set();
  for (const path of paths) {
    for (let dir = parent(path); dir && !dirs.has(dir); dir = parent(dir)) dirs.add(dir);
  }
  return dirs;
}
function scopedRules(sources) {
  const result = /* @__PURE__ */ new Map();
  for (const [file, source] of sources) result.set(parent(file), (0, import_ignore.default)().add(source));
  return (path, isFolder) => {
    let ignored = false;
    const pieces = path.split("/");
    for (let depth = 0; depth < pieces.length; depth++) {
      const set = result.get(pieces.slice(0, depth).join("/"));
      if (!set) continue;
      const match = set.test(pieces.slice(depth).join("/") + (isFolder ? "/" : ""));
      if (match.ignored) ignored = true;
      if (match.unignored) ignored = false;
    }
    return ignored;
  };
}
async function readLocal(adapter, path) {
  try {
    return await adapter.readBinary(path);
  } catch (err) {
    if (!await adapter.exists(path)) throw new Error("A file moved during sync. Run sync again.");
    throw err;
  }
}
async function localManifest(adapter, tracked, ignored, blocked, scope) {
  const files = /* @__PURE__ */ new Map();
  const directories = prefixes(tracked);
  async function visit(dir, localRules) {
    const list = await adapter.list(dir);
    const ownIgnore = (dir ? dir + "/" : "") + ".gitignore";
    if (list.files.includes(ownIgnore)) localRules = new Map([...localRules, [ownIgnore, await adapter.read(ownIgnore)]]);
    const ignoredHere = scopedRules(localRules);
    for (const path of list.files) {
      if (scope.allowed(path) && !blocked.has(path) && (tracked.has(path) || !ignored(path, false) && !ignoredHere(path, false))) {
        files.set(path, await blobOid(await readLocal(adapter, path)));
      }
    }
    for (const path of list.folders) {
      if (scope.allowed(path, true) && !blocked.has(path) && (directories.has(path) || !ignored(path, true) && !ignoredHere(path, true))) await visit(path, localRules);
    }
  }
  await visit("", /* @__PURE__ */ new Map());
  for (const path of tracked) {
    if (files.has(path)) continue;
    const hash = await currentOid(adapter, path);
    if (hash) files.set(path, hash);
  }
  return files;
}
function planChanges(base, local, remote, send) {
  const incoming = [], outgoing = [], conflicts2 = [];
  const paths = /* @__PURE__ */ new Set([...base.keys(), ...local.keys(), ...remote.keys()]);
  for (const path of paths) {
    const before = base.get(path), here = local.get(path), there = remote.get(path);
    if (here === there) continue;
    const change = { path, before, here, there };
    if (here === before) incoming.push(change);
    else if (there === before) {
      if (send) outgoing.push(change);
    } else conflicts2.push(change);
  }
  return { incoming, outgoing, conflicts: conflicts2 };
}
function checkNames(paths) {
  const aliases = /* @__PURE__ */ new Map(), leaves = new Set(paths);
  for (const path of leaves) {
    let current = "";
    for (const part of path.split("/")) {
      current += (current ? "/" : "") + part;
      const key = current.normalize("NFC").toLowerCase();
      const other = aliases.get(key);
      if (other && other !== current || current !== path && leaves.has(current)) {
        throw new Error("Conflicting file names or case variants. Rename one before syncing: " + current);
      }
      aliases.set(key, current);
    }
  }
}
async function currentOid(adapter, path) {
  const stat = await adapter.stat(path);
  if (!stat) return void 0;
  if (stat.type !== "file") throw new Error("A folder already exists at this file path: " + path);
  return blobOid(await readLocal(adapter, path));
}
async function mkdirs(adapter, path) {
  const dir = parent(path);
  if (!dir) return;
  const stat = await adapter.stat(dir);
  if (stat?.type === "folder") return;
  if (stat) throw new Error("A file is blocking the folder: " + dir);
  await mkdirs(adapter, dir);
  await adapter.mkdir(dir);
}
function copyPath(path, oid) {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dir = parent(path).split("/").map((part) => part.startsWith(".") ? "Config-" + part.slice(1) : part).join("/");
  const index = name.lastIndexOf(".");
  const stem = index > 0 ? name.slice(0, index) : name;
  const ext = index > 0 ? name.slice(index) : "";
  return "Sync conflicts/" + (dir ? dir + "/" : "") + stem + " (local " + oid.slice(0, 10) + ")" + ext;
}
async function saveCopy(adapter, change, remote) {
  if (!change.here) return;
  await adapter.flush?.(change.path);
  const data = await readLocal(adapter, change.path);
  if (await blobOid(data) !== change.here) throw new Error("Edited during sync. Please retry: " + change.path);
  const target = copyPath(change.path, change.here);
  if (remote.has(target) && remote.get(target) !== change.here) throw new Error("A different conflict copy already exists on GitHub: " + target);
  const existing = await currentOid(adapter, target);
  if (existing === change.here) return;
  if (existing) throw new Error("A previous conflict copy has been edited. Rename it before syncing: " + target);
  await mkdirs(adapter, target);
  await adapter.writeBinary(target, data);
  if (await currentOid(adapter, target) !== change.here) throw new Error("Could not verify the local conflict copy: " + target);
}
async function applyRemote(adapter, api, change) {
  const { path, here, there } = change;
  const bytes = there ? await api.readBlob(there) : null;
  await adapter.flush?.(path);
  if (await currentOid(adapter, path) !== here) throw new Error("Local file changed during download. Run sync again: " + path);
  if (bytes) {
    await mkdirs(adapter, path);
    await adapter.writeBinary(path, bytes);
    if (await currentOid(adapter, path) !== there) throw new Error("The file on disk does not match the downloaded revision: " + path);
  } else if (here) {
    await adapter.trashLocal(path);
    if (await adapter.exists(path)) throw new Error("Could not move the file to the vault trash: " + path);
  }
}
var HeadMoved = class extends Error {
};
function setRevision(files, path, sha) {
  if (sha) files.set(path, sha);
  else files.delete(path);
}
async function uploadBytes(adapter, change) {
  await adapter.flush?.(change.path);
  const bytes = await readLocal(adapter, change.path);
  if (await blobOid(bytes) !== change.here) throw new Error("Edited during upload. Run sync again: " + change.path);
  return bytes;
}
async function synchronize({
  adapter,
  api,
  target,
  state,
  scope = fileScope(),
  send = true,
  fastReceive = false,
  manualPanel = false,
  save,
  review,
  progress = () => {
  }
}) {
  const previous = fromState(state, target, scope);
  const base = previous || /* @__PURE__ */ new Map();
  const first = !previous;
  const knownHead = fastReceive && !send && previous && state.settled ? state.head : void 0;
  let snapshot = await api.snapshot(knownHead);
  if (snapshot.unchanged) return { first: false, head: snapshot.head, received: 0, sent: 0, copies: 0, deferred: 0, conflicts: 0 };
  const remote = new Map([...snapshot.entries].filter(([path]) => scope.allowed(path)).map(([path, entry]) => [path, entry.sha]));
  for (const path of base.keys()) {
    if ([...snapshot.blocked].some((root) => path === root || path.startsWith(root + "/"))) base.delete(path);
  }
  const tracked = /* @__PURE__ */ new Set([...base.keys(), ...remote.keys()]);
  progress("Comparing local files\u2026");
  await adapter.flush?.();
  const local = await localManifest(adapter, tracked, scopedRules(snapshot.rules), snapshot.blocked, scope);
  checkNames(/* @__PURE__ */ new Set([...local.keys(), ...remote.keys()]));
  const plan = planChanges(base, local, remote, true);
  const canSend = send && !first;
  const merges = /* @__PURE__ */ new Map();
  for (const change of plan.conflicts) {
    const model = await prepareMerge(change, adapter, api, snapshot.entries.get(change.path)?.size);
    if (model) merges.set(change.path, model);
  }
  let decision = { selected: /* @__PURE__ */ new Set(), conflicts: /* @__PURE__ */ new Map() };
  if (manualPanel || plan.conflicts.some((change) => canSend || merges.get(change.path)?.overlaps !== 0) || canSend && (plan.incoming.length || plan.outgoing.length)) {
    decision = await review({
      incoming: plan.incoming,
      outgoing: canSend ? plan.outgoing : [],
      conflicts: plan.conflicts,
      merges,
      canSend,
      remoteSize: (path) => snapshot.entries.get(path)?.size
    });
    if (!decision) return { canceled: true };
  }
  if ((manualPanel || plan.conflicts.length || canSend && (plan.incoming.length || plan.outgoing.length)) && await api.head() !== snapshot.head) throw new HeadMoved("The remote branch changed during review.");
  const outgoing = canSend ? plan.outgoing.filter((change) => decision.selected.has(change.path)) : [];
  let pending = plan.outgoing.length - outgoing.length;
  const inbound = [...plan.incoming], keepBoth = [], intended = new Map(remote);
  let deferred = 0, merged = 0;
  for (const change of plan.conflicts) {
    const model = merges.get(change.path);
    const choice = decision.conflicts.get(change.path) ?? (model?.overlaps === 0 ? { kind: "merge" } : "later");
    if (choice?.kind === "merge" && model && (!choice.send || canSend)) {
      const text = mergeResult(model, choice.sides);
      const data = new TextEncoder().encode(text).buffer;
      const sha = await blobOid(data);
      inbound.push({ ...change, merge: { text, data, sha, original: model.originalLocal } });
      if (sha !== change.there) {
        if (choice.send) outgoing.push({ ...change, here: sha });
        else pending++;
      }
      merged++;
    } else if (choice === "later") {
      setRevision(intended, change.path, change.before);
      deferred++;
    } else if (choice === "local" && canSend) {
      setRevision(intended, change.path, change.before);
      outgoing.push(change);
    } else if (choice === "keep-local" && (!canSend || !decision.selected.has(change.path))) {
      pending++;
    } else if (choice === "remote" || choice === "both") {
      if (choice === "both" && change.here) keepBoth.push(change);
      inbound.push(change);
    } else {
      throw new Error("Invalid conflict decision for " + change.path);
    }
  }
  for (const change of keepBoth) await saveCopy(adapter, change, remote);
  let received = 0;
  const acknowledged = previous && new Map(previous);
  try {
    for (const change of inbound) {
      progress("Receiving " + (received + 1) + "/" + inbound.length + " \xB7 " + change.path);
      if (change.merge) {
        await adapter.flush?.(change.path);
        const { text, data, sha, original } = change.merge;
        if (adapter.mergeText) await adapter.mergeText(change.path, original, text);
        else {
          if (await currentOid(adapter, change.path) !== change.here) throw new Error("Edited during merge: " + change.path);
          await adapter.writeBinary(change.path, data);
        }
        if (await currentOid(adapter, change.path) !== sha) throw new Error("Merged text changed before verification: " + change.path);
      } else await applyRemote(adapter, api, change);
      if (acknowledged) setRevision(acknowledged, change.path, change.there);
      received++;
    }
  } finally {
    if (acknowledged && received) await save({ ...state, settled: false, files: [...acknowledged] });
  }
  const baseline = (head2, files, settled) => ({
    version: 1,
    ...target,
    settings: scope.settings,
    configDir: scope.configDir,
    head: head2,
    files: [...files],
    settled
  });
  let head = snapshot.head;
  const sent = outgoing.length;
  if (sent && !head) {
    const index = outgoing.findIndex((change) => change.here);
    if (index < 0) throw new Error("The empty branch has no file to commit.");
    const [initial] = outgoing.splice(index, 1);
    head = await api.initialize(initial.path, await uploadBytes(adapter, initial), initial.here);
    intended.set(initial.path, initial.here);
    await save(baseline(head, intended, false));
    if (outgoing.length) {
      snapshot = await api.snapshot();
      if (snapshot.head !== head) throw new HeadMoved("The branch changed after its first commit.");
    }
  }
  if (outgoing.length) {
    const changes = [];
    for (const change of outgoing) {
      const { path, here } = change;
      progress("Preparing commit \xB7 " + path);
      if (here) {
        await api.putBlob(await uploadBytes(adapter, change), here);
      } else {
        await adapter.flush?.(path);
        if (await currentOid(adapter, path)) throw new Error("The deleted file reappeared. Run sync again: " + path);
      }
      setRevision(intended, path, here);
      changes.push({ path, mode: snapshot.entries.get(path)?.mode || "100644", type: "blob", sha: here || null });
    }
    head = await api.commit(snapshot, changes);
  } else if (await api.head() !== head) {
    throw new HeadMoved("The remote branch changed.");
  }
  await save(baseline(head, intended, deferred === 0));
  return { first, head, received, sent, pending, merged, copies: keepBoth.length, deferred, conflicts: plan.conflicts.length };
}

// src/github.js
var host = "https://api.github.com";
var moveRef = "mutation UpdateBranch($input: UpdateRefsInput!) { updateRefs(input: $input) { clientMutationId } }";
var encodePath = (path) => path.split("/").map(encodeURIComponent).join("/");
function checkedOid(value) {
  if (!validOid(value)) throw new Error("GitHub returned an invalid Git object identifier.");
  return value;
}
function errorDetail(message) {
  return typeof message === "string" ? message.replace(/[\r\n\t]+/g, " ").slice(0, 360) : "";
}
var GitHubError = class extends Error {
  constructor(status, detail) {
    const messages = {
      401: "GitHub rejected the token. Reconnect in the plugin settings.",
      403: "GitHub refused the request. Check the token's Contents permission, branch rules and API rate limit.",
      404: "Repository, branch or file not found. Check the repository name and the token's access.",
      409: "The GitHub repository or branch has changed. Sync again.",
      413: "GitHub rejected a file because of its size.",
      422: "GitHub rejected the proposed change. Check the branch rules and file size.",
      429: "GitHub is rate-limiting requests. Try again later."
    };
    const summary = messages[status] || "GitHub request failed (HTTP " + status + ").";
    super(detail ? summary + " GitHub: " + detail : summary);
    this.status = status;
  }
};
var GitHub = class {
  constructor({ repository, branch }, token, request, base64, scope = fileScope()) {
    this.name = repositoryName(repository);
    this.branch = branch ? branchName(branch) : "";
    this.root = "/repos/" + encodePath(this.name);
    this.token = token;
    this.request = request;
    this.base64 = base64;
    this.scope = scope;
  }
  async call(path, method = "GET", body, binary = false) {
    const response = await this.request({
      url: host + path,
      method,
      throw: false,
      headers: {
        Authorization: "Bearer " + this.token,
        Accept: binary ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...body ? { "Content-Type": "application/json" } : {}
      },
      ...body ? { body: JSON.stringify(body) } : {}
    });
    if (response.status < 200 || response.status >= 300) {
      let detail;
      try {
        detail = errorDetail(response.json?.message);
      } catch {
      }
      throw new GitHubError(response.status, detail);
    }
    return binary ? response.arrayBuffer : response.json;
  }
  async repository() {
    const info = await this.call(this.root);
    if (info.private !== true || info.full_name?.toLowerCase() !== this.name.toLowerCase() || !info.node_id) {
      throw new Error("Choose a private GitHub repository that you own or can access.");
    }
    this.defaultBranch = branchName(info.default_branch);
    this.branch ||= this.defaultBranch;
    return info;
  }
  async head() {
    try {
      const ref = await this.call(this.root + "/git/ref/heads/" + encodePath(this.branch));
      if (ref.ref !== "refs/heads/" + this.branch) throw new Error("The response names a different Git branch.");
      return checkedOid(ref.object?.sha);
    } catch (error) {
      if (![404, 409].includes(error.status)) throw error;
      const branches = await this.call(this.root + "/branches?per_page=1");
      if (Array.isArray(branches) && !branches.length && this.branch === this.defaultBranch) return null;
      throw new Error("Branch not found. Select an existing branch, or the default branch of a new repository.");
    }
  }
  async readBlob(sha) {
    const bytes = await this.call(this.root + "/git/blobs/" + checkedOid(sha), "GET", void 0, true);
    if (await blobOid(bytes) !== sha) throw new Error("The downloaded file failed Git's integrity check.");
    return bytes;
  }
  async noteHistory(path, head, page = 1) {
    if (!this.scope.allowed(path) || !Number.isSafeInteger(page) || page < 1) throw new Error("Invalid note history request.");
    const query = new URLSearchParams({ sha: checkedOid(head), path, per_page: "20", page: String(page) });
    const rows = await this.call(this.root + "/commits?" + query);
    return rows.map((row) => ({
      sha: checkedOid(row.sha),
      message: row.commit.message.split("\n")[0],
      date: row.commit.author?.date || row.commit.committer?.date || ""
    }));
  }
  async noteRevision(path, commit) {
    if (!this.scope.allowed(path)) throw new Error("This path is outside the sync scope.");
    let item;
    try {
      item = await this.call(this.root + "/contents/" + encodePath(path) + "?ref=" + checkedOid(commit));
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
    if (item.type !== "file" || item.path !== path || item.submodule_git_url || item.target) {
      throw new Error("This revision is not a regular file.");
    }
    return { sha: checkedOid(item.sha), size: item.size };
  }
  async allEntries(tree) {
    const answer = await this.call(this.root + "/git/trees/" + tree + "?recursive=1");
    if (!answer.truncated) return answer.tree;
    const result = [];
    const visit = async (id, prefix) => {
      const level = await this.call(this.root + "/git/trees/" + checkedOid(id));
      if (level.truncated) throw new Error("GitHub could not return the complete directory listing.");
      for (const item of level.tree) {
        const path = prefix + item.path;
        if (item.type === "tree") {
          if (this.scope.allowed(path, true)) await visit(item.sha, path + "/");
        } else result.push({ ...item, path });
      }
    };
    await visit(tree, "");
    return result;
  }
  async snapshot(knownHead) {
    const info = await this.repository();
    const head = await this.head();
    if (head && head === knownHead) return { head, unchanged: true };
    const entries = /* @__PURE__ */ new Map(), rules = /* @__PURE__ */ new Map(), blocked = /* @__PURE__ */ new Set();
    let tree = null;
    if (head) {
      const commit = await this.call(this.root + "/git/commits/" + head);
      tree = checkedOid(commit.tree?.sha);
      for (const item of await this.allEntries(tree)) {
        const { path, type, mode } = item;
        if (type === "tree") continue;
        if (type === "blob" && mode === "100644" && (path === ".gitignore" || path.endsWith("/.gitignore") && this.scope.allowed(path.slice(0, -11), true))) {
          rules.set(path, new TextDecoder().decode(await this.readBlob(item.sha)));
        }
        if (!this.scope.allowed(path) && !this.scope.allowed(path, true)) continue;
        if (type !== "blob" || !["100644", "100755"].includes(mode)) blocked.add(path);
        else if (this.scope.allowed(path)) entries.set(path, { mode, sha: checkedOid(item.sha), size: item.size });
      }
    }
    return { head, tree, entries, rules, blocked, node: info.node_id };
  }
  encoded(bytes) {
    if (bytes.byteLength > 100 * 1024 * 1024) throw new Error("A file exceeds GitHub's 100 MiB blob limit.");
    return this.base64(bytes);
  }
  async initialize(path, bytes, expected) {
    if (await this.head()) throw new HeadMoved("The branch already has a first commit.");
    try {
      const result = await this.call(this.root + "/contents/" + encodePath(path), "PUT", {
        branch: this.branch,
        message: "Add " + path,
        content: this.encoded(bytes)
      });
      if (result.content?.sha !== expected) throw new Error("The first uploaded file failed its integrity check.");
      return checkedOid(result.commit?.sha);
    } catch (error) {
      if ([409, 422].includes(error.status) && await this.head()) throw new HeadMoved("The branch changed.");
      throw error;
    }
  }
  async putBlob(bytes, expected) {
    const result = await this.call(this.root + "/git/blobs", "POST", { content: this.encoded(bytes), encoding: "base64" });
    if (result.sha !== expected) throw new Error("The uploaded file failed its integrity check.");
  }
  async commit(snapshot, changes) {
    const tree = await this.call(this.root + "/git/trees", "POST", { base_tree: snapshot.tree, tree: changes });
    const commit = await this.call(this.root + "/git/commits", "POST", {
      message: "Sync vault files",
      tree: checkedOid(tree.sha),
      parents: [snapshot.head]
    });
    const after = checkedOid(commit.sha);
    try {
      const result = await this.call("/graphql", "POST", { query: moveRef, variables: { input: {
        repositoryId: snapshot.node,
        clientMutationId: after,
        refUpdates: [{ name: "refs/heads/" + this.branch, beforeOid: snapshot.head, afterOid: after, force: false }]
      } } });
      if (!result?.data?.updateRefs || result.errors?.length) {
        const reason = errorDetail(result?.errors?.[0]?.message);
        throw new Error(reason ? "GitHub: " + reason : "GitHub did not confirm the branch update.");
      }
    } catch (error) {
      let head;
      try {
        head = await this.head();
      } catch {
        throw error;
      }
      if (head === after) return after;
      if (head !== snapshot.head) throw new HeadMoved("Another device pushed first.");
      throw error;
    }
    return after;
  }
};

// src/plugin.js
var connectionKey = "vault-branch-sync.connection.v1";
var baselineKey = "vault-branch-sync.baseline.v1";
var autoKey = "vault-branch-sync.auto-receive";
var statusKey = "vault-branch-sync.last-sync";
var desktopGitKey = "vault-branch-sync.desktop-git";
var gitPrefsKey = "vault-branch-sync.git-options.v1";
var tokenPage = "https://github.com/settings/personal-access-tokens/new?name=Vault%20Branch%20Sync&contents=write";
function vaultFiles(app, scope) {
  const vault = app.vault, disk = vault.adapter;
  const isConfig = (path) => path === scope.configDir || path.startsWith(scope.configDir + "/");
  return {
    async list(dir) {
      if (isConfig(dir)) return disk.list(dir);
      const folder = dir ? vault.getFolderByPath(dir) : vault.getRoot();
      const files = [], folders = [];
      for (const item of folder?.children || []) (item instanceof import_obsidian4.TFolder ? folders : files).push(item.path);
      const rule = (dir ? dir + "/" : "") + ".gitignore";
      if (await disk.exists(rule)) files.push(rule);
      if (!dir && scope.settings && !folders.includes(scope.configDir) && await disk.exists(scope.configDir)) folders.push(scope.configDir);
      return { files, folders };
    },
    stat: (path) => disk.stat(path),
    exists: (path) => disk.exists(path),
    read: (path) => disk.read(path),
    readBinary: (path) => disk.readBinary(path),
    async mergeText(path, original, merged) {
      const file = vault.getFileByPath(path);
      if (!file) throw new Error("Moved during merge: " + path);
      await vault.process(file, (current) => {
        if (current !== original) throw new Error("Edited during merge: " + path);
        return merged;
      });
    },
    async flush(path) {
      const view = app.workspace.getActiveViewOfType(import_obsidian4.TextFileView);
      if (view?.file && (!path || view.file.path === path)) await view.save(false);
    },
    mkdir: (path) => isConfig(path) ? disk.mkdir(path) : vault.createFolder(path),
    writeBinary(path, bytes) {
      if (isConfig(path)) return disk.writeBinary(path, bytes);
      const file = vault.getFileByPath(path);
      if (file) return vault.modifyBinary(file, bytes);
      return vault.createBinary(path, bytes);
    },
    trashLocal(path) {
      const file = vault.getFileByPath(path);
      return file ? vault.trash(file, false) : disk.trashLocal(path);
    }
  };
}
var Settings = class extends import_obsidian4.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const el = this.containerEl, plugin = this.plugin, current = plugin.connection();
    el.empty();
    const native = plugin.usesDesktopGit();
    new import_obsidian4.Setting(el).setName(t("Sync notes", "\u540C\u6B65\u7B14\u8BB0")).setDesc(t("Select files and choose Sync to receive updates and send the selection.", "\u52FE\u9009\u6587\u4EF6\u540E\u70B9\u300C\u540C\u6B65\u300D\uFF0C\u5148\u63A5\u6536\u66F4\u65B0\uFF0C\u518D\u4E0A\u4F20\u6240\u9009\u6587\u4EF6\u3002")).addButton((b) => b.setButtonText(t("Open sync panel", "\u6253\u5F00\u540C\u6B65\u9762\u677F")).setCta().onClick(() => {
      this.app.workspace.containerEl.ownerDocument.defaultView.focus();
      void plugin.openChanges();
    }));
    if (!import_obsidian4.Platform.isMobile) {
      new import_obsidian4.Setting(el).setName(t("Use the local Git checkout", "\u4F7F\u7528\u672C\u5730 Git \u5DE5\u4F5C\u533A")).setDesc(t("Review changes and stage files with the system Git installed on this computer.", "\u7528\u8FD9\u53F0\u7535\u8111\u7684\u7CFB\u7EDF Git \u67E5\u770B\u5DEE\u5F02\u3001\u6682\u5B58\u548C\u540C\u6B65\u7B14\u8BB0\u3002")).addToggle((toggle) => toggle.setValue(native).onChange(async (value) => {
        try {
          if (plugin.busy) throw new Error(t("Wait for the current sync to finish.", "\u8BF7\u7B49\u5F53\u524D\u540C\u6B65\u5B8C\u6210\u3002"));
          if (value) await plugin.desktop();
          this.app.saveLocalStorage(desktopGitKey, value);
          plugin.native = value;
          plugin.scheduleReceive();
          plugin.refreshViews();
        } catch (error) {
          new import_obsidian4.Notice(error.message, 9e3);
        }
        this.display();
      }));
    }
    if (native) {
      new import_obsidian4.Setting(el).setName(t("Git workspace", "Git \u5DE5\u4F5C\u533A")).setDesc(t("Inspect diffs, stage individual hunks, and manage local commits.", "\u67E5\u770B\u5DEE\u5F02\u3001\u9010\u6BB5\u6682\u5B58\u6216\u7BA1\u7406\u672C\u5730\u63D0\u4EA4\u3002")).addButton((b) => b.setButtonText(t("Open Git workspace", "\u6253\u5F00 Git \u5DE5\u4F5C\u533A")).onClick(() => plugin.openGitWorkspace()));
      new import_obsidian4.Setting(el).setName(t("Pull when opening this vault", "\u6253\u5F00\u7B14\u8BB0\u5E93\u65F6\u62C9\u53D6")).setDesc(t("Fast-forward a clean checkout on startup. If you have local changes or the branches have diverged, open the sync panel.", "\u542F\u52A8\u65F6\u4F1A\u5FEB\u8FDB\u5E72\u51C0\u7684\u5DE5\u4F5C\u533A\u3002\u6709\u672C\u5730\u6539\u52A8\u6216\u5206\u652F\u5206\u53C9\u65F6\uFF0C\u53EF\u6253\u5F00\u540C\u6B65\u9762\u677F\u5904\u7406\u3002")).addToggle((toggle) => toggle.setValue(plugin.gitPrefs.pullOnOpen).onChange((value) => plugin.setGitPref("pullOnOpen", value)));
      new import_obsidian4.Setting(el).setName(t("Commit message", "\u63D0\u4EA4\u8BF4\u660E")).setDesc(t("Use {{date}} for the current date and time.", "\u7528 {{date}} \u63D2\u5165\u5F53\u524D\u65E5\u671F\u548C\u65F6\u95F4\u3002")).addText((input) => input.setValue(plugin.gitPrefs.message).onChange((value) => plugin.setGitPref("message", value)));
      new import_obsidian4.Setting(el).setName(t("Allow pushing this checkout", "\u5141\u8BB8\u63A8\u9001\u672C\u5730\u63D0\u4EA4")).addToggle((toggle) => toggle.setValue(!plugin.gitPrefs.disablePush).onChange((value) => plugin.setGitPref("disablePush", !value)));
    } else this.showConnection(el, plugin, current);
    if (!native) new import_obsidian4.Setting(el).setName(t("Receive when opening or returning to this vault", "\u6253\u5F00\u7B14\u8BB0\u5E93\u6216\u56DE\u5230\u524D\u53F0\u65F6\u81EA\u52A8\u63A5\u6536")).setDesc(t(
      "On this device, download GitHub changes and leave conflicts for review. Uploads are always manual.",
      "\u6B64\u8BBE\u5907\u4F1A\u81EA\u52A8\u63A5\u6536 GitHub \u66F4\u65B0\uFF0C\u9047\u5230\u51B2\u7A81\u7559\u5F85\u4F60\u9009\u62E9\u3002\u4E0A\u4F20\u4ECD\u7531\u4F60\u624B\u52A8\u53D1\u8D77\u3002"
    )).addToggle((toggle) => toggle.setValue(plugin.autoEnabled()).onChange((value) => {
      this.app.saveLocalStorage(autoKey, value);
      plugin.scheduleReceive();
    }));
    this.statusSetting = new import_obsidian4.Setting(el).setName(t("Sync status on this device", "\u672C\u8BBE\u5907\u540C\u6B65\u72B6\u6001"));
    plugin.refreshStatus();
  }
  showConnection(el, plugin, current) {
    let repoInput, branchInput, tokenInput, share = current?.settings ?? false;
    new import_obsidian4.Setting(el).setName(t("Private GitHub repository", "GitHub \u79C1\u6709\u4ED3\u5E93")).setDesc(t("Use a repository for your vault. Enter owner/name or its GitHub URL.", "\u586B\u5199\u7B14\u8BB0\u4ED3\u5E93\u7684 owner/name \u6216 GitHub \u5730\u5740\u3002")).addText((input) => {
      repoInput = input;
      input.setPlaceholder("owner/my-notes").setValue(current?.repository || "");
    });
    new import_obsidian4.Setting(el).setName(t("Branch", "\u5206\u652F")).setDesc(t("Leave blank to use the repository's default branch.", "\u7559\u7A7A\u65F6\u4F7F\u7528\u4ED3\u5E93\u9ED8\u8BA4\u5206\u652F\u3002")).addText((input) => {
      branchInput = input;
      input.setPlaceholder(t("Default branch", "\u9ED8\u8BA4\u5206\u652F")).setValue(current?.branch || "");
    });
    const tokenSetting = new import_obsidian4.Setting(el).setName(t("GitHub token", "GitHub \u4EE4\u724C"));
    tokenSetting.descEl.appendText(t("Choose only your vault repository and grant Contents read and write. ", "\u53EA\u9009\u62E9\u81EA\u5DF1\u7684\u7B14\u8BB0\u4ED3\u5E93\uFF0C\u6388\u4E88 Contents \u8BFB\u5199\u6743\u9650\u3002"));
    tokenSetting.descEl.createEl("a", { text: t("Create a fine-grained token on GitHub", "\u5230 GitHub \u521B\u5EFA\u7EC6\u7C92\u5EA6\u4EE4\u724C"), href: tokenPage });
    tokenSetting.addText((input) => {
      tokenInput = input;
      input.inputEl.type = "password";
      input.inputEl.autocomplete = "off";
      input.inputEl.spellcheck = false;
      input.setPlaceholder(current ? t("Saved on this device", "\u672C\u8BBE\u5907\u5DF2\u4FDD\u5B58") : t("Paste token", "\u7C98\u8D34\u4EE4\u724C"));
    });
    new import_obsidian4.Setting(el).setName(t("Include settings and themes", "\u540C\u6B65\u5E38\u7528\u8BBE\u7F6E\u4E0E\u4E3B\u9898")).setDesc(t(
      "Also sync appearance, hotkeys, themes and CSS snippets in this vault's configuration folder. Close and reopen the vault to apply downloaded appearance changes.",
      "\u540C\u65F6\u540C\u6B65\u5916\u89C2\u3001\u5FEB\u6377\u952E\u3001\u4E3B\u9898\u548C CSS \u7247\u6BB5\u3002\u63A5\u6536\u540E\u91CD\u65B0\u6253\u5F00\u5E93\u5373\u53EF\u52A0\u8F7D\u5916\u89C2\u3002"
    )).addToggle((toggle) => toggle.setValue(share).onChange((value) => {
      share = value;
    }));
    new import_obsidian4.Setting(el).setName(t("Connect this device", "\u8FDE\u63A5\u672C\u8BBE\u5907")).setDesc(t(
      "A new connection starts with a download. Later you can choose which files to commit.",
      "\u65B0\u8FDE\u63A5\u9996\u6B21\u53EA\u63A5\u6536\uFF0C\u4E4B\u540E\u53EF\u4EE5\u9009\u62E9\u8981\u63D0\u4EA4\u7684\u6587\u4EF6\u3002"
    )).addButton((button) => button.setButtonText(t("Save connection", "\u4FDD\u5B58\u8FDE\u63A5")).setCta().onClick(async () => {
      if (plugin.busy) return;
      button.setDisabled(true);
      try {
        await plugin.connect(repoInput.getValue(), branchInput.getValue(), tokenInput.getValue(), share);
        tokenInput.setValue("");
        this.display();
        new import_obsidian4.Notice(t("Connected. Open the sync panel to download the branch.", "\u5DF2\u8FDE\u63A5\u3002\u6253\u5F00\u540C\u6B65\u9762\u677F\u63A5\u6536\u8FD9\u4E2A\u5206\u652F\u3002"));
      } catch (error) {
        new import_obsidian4.Notice(error.message, 1e4);
      } finally {
        button.setDisabled(false);
      }
    }));
  }
  hide() {
    this.statusSetting = null;
  }
};
var VaultBranchSync = class extends import_obsidian4.Plugin {
  async onload() {
    this.busy = false;
    this.active = true;
    this.ready = false;
    if (!import_obsidian4.Platform.isMobile) await this.prepareDesktop();
    this.settingsTab = new Settings(this.app, this);
    this.addSettingTab(this.settingsTab);
    this.addCommand({ id: "open-changes", name: t("Open sync panel", "\u6253\u5F00\u540C\u6B65\u9762\u677F"), callback: () => this.openChanges() });
    if (!import_obsidian4.Platform.isMobile) {
      this.statusBar = this.addStatusBarItem();
      this.registerView(changesViewType, (leaf) => new ChangesView(leaf, this));
      this.addCommand({ id: "git-workspace", name: t("Open Git workspace", "\u6253\u5F00 Git \u5DE5\u4F5C\u533A"), checkCallback: (checking) => {
        if (!this.usesDesktopGit()) return false;
        if (!checking) void this.openGitWorkspace();
        return true;
      } });
      this.addCommand({
        id: "sync-all",
        name: t("Commit and sync the entire checkout", "\u63D0\u4EA4\u5E76\u540C\u6B65\u6574\u4E2A\u5DE5\u4F5C\u533A"),
        checkCallback: (checking) => {
          if (!this.usesDesktopGit()) return false;
          if (!checking) void this.perform("all");
          return true;
        }
      });
    }
    this.ribbon = this.addRibbonIcon("refresh-cw", t("Sync vault with GitHub", "\u540C\u6B65\u7B14\u8BB0\u5230 GitHub"), () => this.openChanges());
    this.registerObsidianProtocolHandler("vault-branch-sync", () => this.openChanges());
    this.refreshStatus();
    this.addCommand({ id: "sync", name: t("Sync with GitHub", "\u4E0E GitHub \u540C\u6B65"), callback: () => this.openChanges() });
    this.addCommand({ id: "receive", name: t("Receive changes from GitHub", "\u4EC5\u63A5\u6536 GitHub \u66F4\u65B0"), callback: () => this.run(false) });
    if (!import_obsidian4.Platform.isMobile) this.addCommand({
      id: "git-diff",
      name: t("View Git diff for current file", "\u67E5\u770B\u5F53\u524D\u6587\u4EF6\u7684 Git \u5DEE\u5F02"),
      checkCallback: (checking) => {
        if (!this.usesDesktopGit() || !this.app.workspace.getActiveFile()) return false;
        if (!checking) void this.openGitWorkspace(this.app.workspace.getActiveFile().path);
        return true;
      }
    });
    this.addCommand({ id: "show-status", name: t("Show sync status", "\u67E5\u770B\u540C\u6B65\u72B6\u6001"), callback: () => new import_obsidian4.Notice(this.statusText(), 8e3) });
    const historyTitle = t("View note history", "\u67E5\u770B\u672C\u7BC7\u7B14\u8BB0\u5386\u53F2");
    this.addCommand({ id: "note-history", name: historyTitle, checkCallback: (checking) => {
      const file = this.app.workspace.getActiveFile();
      if (!file || !isMarkdownNote(file.path)) return false;
      if (!checking) this.openHistory(file);
      return true;
    } });
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (file.extension && isMarkdownNote(file.path)) menu.addItem((item) => item.setTitle(historyTitle).setIcon("history").onClick(() => this.openHistory(file)));
    }));
    this.app.workspace.onLayoutReady(() => {
      if (!this.active) return;
      this.doc = this.app.workspace.containerEl.ownerDocument;
      this.win = this.doc.defaultView;
      this.ready = true;
      this.registerDomEvent(this.doc, "visibilitychange", () => this.scheduleReceive());
      this.registerDomEvent(this.win, "focus", () => this.scheduleReceive());
      this.scheduleReceive();
      if (this.usesDesktopGit() && this.gitPrefs.pullOnOpen && !this.app.plugins?.enabledPlugins?.has("obsidian-git")) void this.perform("startup");
    });
  }
  onunload() {
    this.active = false;
    this.win?.clearTimeout(this.autoTimer);
    this.reviewModal?.close();
    this.historyModal?.close();
  }
  autoEnabled() {
    return this.app.loadLocalStorage(autoKey) === true;
  }
  async prepareDesktop() {
    const disk = this.app.vault.adapter;
    const choice = this.app.loadLocalStorage(desktopGitKey);
    this.native = choice ?? (!this.connection() && await disk.exists(".git"));
    this.gitPrefs = this.app.loadLocalStorage(gitPrefsKey);
    if (this.gitPrefs) return;
    let previous = {};
    if (choice === true && await disk.exists(this.app.vault.configDir + "/plugins/obsidian-git/data.json")) {
      try {
        previous = JSON.parse(await disk.read(this.app.vault.configDir + "/plugins/obsidian-git/data.json"));
      } catch {
      }
    }
    this.gitPrefs = {
      message: previous.commitMessage || t("Sync notes {{date}}", "\u540C\u6B65\u7B14\u8BB0 {{date}}"),
      dateFormat: previous.commitDateFormat || "YYYY-MM-DD HH:mm:ss",
      pullOnOpen: previous.autoPullOnBoot === true,
      disablePush: previous.disablePush === true
    };
    this.app.saveLocalStorage(gitPrefsKey, this.gitPrefs);
  }
  setGitPref(key, value) {
    this.gitPrefs[key] = value;
    this.app.saveLocalStorage(gitPrefsKey, this.gitPrefs);
  }
  usesDesktopGit() {
    return !import_obsidian4.Platform.isMobile && this.native === true;
  }
  async desktop() {
    const disk = this.app.vault.adapter;
    if (import_obsidian4.Platform.isMobile || !disk.getBasePath || !await disk.exists(".git")) {
      throw new Error(t("Open a vault whose root is a Git checkout, or use a GitHub connection.", "\u8BF7\u6253\u5F00\u6839\u76EE\u5F55\u542B\u6709 .git \u7684\u7B14\u8BB0\u5E93\uFF0C\u6216\u5728\u8BBE\u7F6E\u4E2D\u4F7F\u7528 GitHub \u8FDE\u63A5\u3002"));
    }
    this.repo ??= new VaultGit(disk.getBasePath());
    await this.repo.verifyRoot();
    return this.repo;
  }
  openChanges() {
    return this.usesDesktopGit() ? this.perform("panel") : this.run(true);
  }
  figureChoices(files) {
    const eligible = new Set(files.filter((change) => change.here).map((change) => change.path));
    const { metadataCache, vault } = this.app;
    const meta = (path) => {
      const file = vault.getFileByPath(path);
      return file && metadataCache.getFileCache(file);
    };
    return (path) => relatedFigures(
      path,
      eligible,
      meta(path),
      (link, source) => metadataCache.getFirstLinkpathDest((0, import_obsidian4.parseLinktext)(link).path, source)?.path,
      (path2) => /\.excalidraw(?:\.md)?$/i.test(path2) || Boolean(/\.md$/i.test(path2) && meta(path2)?.frontmatter?.["excalidraw-plugin"])
    );
  }
  showReview(plan, compare, figures) {
    if (!this.active) return null;
    return new Promise((finish) => {
      this.reviewModal = new SyncReview(this.app, plan, compare, (result) => {
        this.reviewModal = null;
        finish(result);
      }, figures);
      this.reviewModal.open();
    });
  }
  async openGitWorkspace(path) {
    if (!this.usesDesktopGit()) return this.run(true);
    const workspace = this.app.workspace;
    let leaf = workspace.getLeavesOfType(changesViewType)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false) || workspace.getLeaf("tab");
      await leaf.setViewState({ type: changesViewType, active: true });
    }
    await workspace.revealLeaf(leaf);
    if (path) {
      try {
        const status = await (await this.desktop()).status();
        const group = ["conflicted", "unstaged", "staged"].find((key) => status[key].some((entry) => entry.path === path));
        if (group) await leaf.view.select(path, group);
        else new import_obsidian4.Notice(t("This file has no Git changes.", "\u8FD9\u4EFD\u6587\u4EF6\u6CA1\u6709 Git \u6539\u52A8\u3002"));
      } catch (error) {
        new import_obsidian4.Notice(error.message);
      }
    } else await leaf.view.refresh();
  }
  refreshViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(changesViewType)) void leaf.view.refresh?.();
  }
  async perform(action2, ...args) {
    if (!this.usesDesktopGit() || !this.active) return;
    if (this.busy) {
      if (action2 !== "startup") new import_obsidian4.Notice(t("A Git operation is in progress.", "\u6B63\u5728\u6267\u884C Git \u64CD\u4F5C\u3002"));
      return;
    }
    this.busy = true;
    for (const leaf of this.app.workspace.getLeavesOfType(changesViewType)) leaf.view.setBusy?.(true);
    try {
      const git = await this.desktop();
      const view = this.app.workspace.getActiveViewOfType(import_obsidian4.TextFileView);
      if (view?.file) await view.save(false);
      if (this.gitPrefs.disablePush && ["push", "all"].includes(action2)) {
        throw new Error(t("Pushing is disabled in Vault Branch Sync settings.", "Vault Branch Sync \u8BBE\u7F6E\u5DF2\u7981\u7528\u63A8\u9001\u3002"));
      }
      const template = this.gitPrefs.message.trim() || t("Sync vault changes", "\u540C\u6B65\u7B14\u8BB0");
      const message = template.replaceAll("{{date}}", (0, import_obsidian4.moment)().format(this.gitPrefs.dateFormat));
      let result;
      switch (action2) {
        case "stage":
          await git.stage(args[0]);
          break;
        case "unstage":
          await git.unstage(args[0]);
          break;
        case "stage-all":
          await git.setAllStaged(true, args[0]);
          break;
        case "unstage-all":
          await git.setAllStaged(false, args[0]);
          break;
        case "hunk":
          await git.applyHunk(...args);
          break;
        case "panel":
        case "sync": {
          const disk = this.app.vault.adapter;
          const options = {
            pushEnabled: !this.gitPrefs.disablePush,
            resolve: (drafts) => resolveGitConflicts(git, disk, drafts, (plan, compare) => this.showReview(plan, compare))
          };
          if (action2 === "panel") {
            const plan = await git.selection(disk);
            if (pendingReceive(this.app, plan.branch)) {
              plan.resolving = true;
              plan.outgoing = [];
              plan.selected = [];
            }
            const pending = pendingSync(this.app, plan.branch);
            const choice = await this.showReview({
              ...plan,
              selection: true,
              pending: pending?.sha,
              incoming: [],
              conflicts: [],
              diff: (row) => git.diff(row.path, row.group, row.code),
              hint: plan.resolving ? t("Sync to continue resolving the pending merge.", "\u70B9\u300C\u540C\u6B65\u300D\u7EE7\u7EED\u5904\u7406\u5C1A\u672A\u5B8C\u6210\u7684\u5408\u5E76\u3002") : void 0
            }, void 0, this.figureChoices(plan.outgoing));
            if (!choice || !this.active) break;
            options.retry = choice.retry;
            options.expected = choice.selected;
            if (!plan.resolving) options.apply = () => git.applySelection(plan, choice.selected, disk);
          }
          result = await syncStaged(this.app, git, message, options);
          break;
        }
        case "push":
          result = await pushCurrent(this.app, git);
          break;
        case "commit":
          if ((await git.status()).conflicted.length) throw new Error(t("Resolve conflicts first.", "\u8BF7\u5148\u89E3\u51B3\u5408\u5E76\u51B2\u7A81\u3002"));
          result = t("Committed ", "\u5DF2\u63D0\u4EA4 ") + (await git.commit(message)).slice(0, 7);
          break;
        case "pull":
          try {
            await git.pull();
          } catch (error) {
            if ((await git.status()).conflicted.length) throw new Error(t("Pull needs a merge. Open the conflicted files, edit, stage and sync.", "\u62C9\u53D6\u9047\u5230\u51B2\u7A81\u3002\u6253\u5F00\u51B2\u7A81\u6587\u4EF6\uFF0C\u6574\u7406\u6B63\u6587\u5E76\u6807\u8BB0\u5DF2\u89E3\u51B3\uFF0C\u518D\u4E0A\u4F20\u3002"));
            throw error;
          }
          result = t("Pull complete.", "\u62C9\u53D6\u5B8C\u6210\u3002");
          break;
        case "startup": {
          const status = await git.status();
          if (status.staged.length || status.unstaged.length || status.conflicted.length || await git.hasRef("MERGE_HEAD")) return;
          await git.pull(true);
          break;
        }
        case "all": {
          await git.upstream();
          const status = await git.status();
          if (status.conflicted.length) throw new Error(t("Resolve conflicts before syncing the checkout.", "\u8BF7\u5148\u89E3\u51B3\u51B2\u7A81\uFF0C\u518D\u540C\u6B65\u6574\u4E2A\u5DE5\u4F5C\u533A\u3002"));
          if (status.staged.length || status.unstaged.length || await git.hasRef("MERGE_HEAD")) {
            await git.raw(["add", "-A", "--", "."]);
            await git.commit(message);
          }
          await git.pull();
          result = await pushCurrent(this.app, git);
          break;
        }
      }
      if (result && this.active) new import_obsidian4.Notice(result, 7e3);
      this.gitError = null;
    } catch (error) {
      this.gitError = error.message;
      if (this.active && action2 !== "startup") new import_obsidian4.Notice(error.message, 1e4);
    } finally {
      this.busy = false;
      if (this.active) {
        this.refreshStatus();
        for (const leaf of this.app.workspace.getLeavesOfType(changesViewType)) {
          leaf.view.setBusy?.(false);
          void leaf.view.refresh?.();
        }
      }
    }
  }
  scheduleReceive() {
    if (!this.ready || !this.active) return;
    this.win.clearTimeout(this.autoTimer);
    if (this.usesDesktopGit() || this.doc.hidden || this.busy || !this.autoEnabled() || !this.connection()) return;
    this.autoTimer = this.win.setTimeout(() => {
      if (this.active && !this.doc.hidden && !this.busy && this.autoEnabled()) void this.run(false, true);
    }, 300);
  }
  statusText() {
    if (this.usesDesktopGit()) return this.gitError || t("Local Git checkout \xB7 Select files, then choose Sync.", "\u672C\u5730 Git \u5DE5\u4F5C\u533A \xB7 \u52FE\u9009\u6587\u4EF6\u540E\u70B9\u300C\u540C\u6B65\u300D\u3002");
    const status = this.app.loadLocalStorage(statusKey);
    let text = t("No sync recorded on this device yet.", "\u672C\u8BBE\u5907\u5C1A\u65E0\u540C\u6B65\u8BB0\u5F55\u3002");
    if (status?.lastSuccess) text = t("Last successful sync", "\u4E0A\u6B21\u6210\u529F\u540C\u6B65") + " \xB7 " + new Date(status.lastSuccess).toLocaleString((0, import_obsidian4.getLanguage)());
    else if (status) text = t("Last check reached GitHub", "\u4E0A\u6B21\u68C0\u67E5\u5DF2\u8FDE\u901A GitHub");
    if (status) {
      text += t(" | Last check: received ", " | \u4E0A\u6B21\u68C0\u67E5\u63A5\u6536 ") + status.received + t(", committed ", "\uFF0C\u63D0\u4EA4 ") + status.sent;
      if (status.deferred) text += t(", conflicts to review ", "\uFF0C\u5F85\u5904\u7406\u51B2\u7A81 ") + status.deferred;
      if (status.merged) text += t(", merged ", "\uFF0C\u5DF2\u5408\u5E76 ") + status.merged;
    }
    if (this.lastError) text += " | " + this.lastError;
    return text;
  }
  refreshStatus() {
    const text = this.statusText();
    if (this.ribbon) (0, import_obsidian4.setTooltip)(this.ribbon, panelLabel(), { placement: "right" });
    this.settingsTab?.statusSetting?.setDesc(text);
    if (this.statusBar) {
      if (this.usesDesktopGit()) {
        this.statusBar.setText("Git");
        this.statusBar.setAttribute("aria-label", text);
        this.statusBar.title = text;
        return;
      }
      const status = this.app.loadLocalStorage(statusKey);
      const stamp2 = status?.lastChecked || status?.lastSuccess;
      const time = stamp2 ? new Date(stamp2).toLocaleTimeString((0, import_obsidian4.getLanguage)(), { hour: "2-digit", minute: "2-digit" }) : "\u2014";
      this.statusBar.setText(this.connection() ? "GitHub \xB7 " + time + (status?.deferred || this.lastError ? " \u26A0" : "") : "");
      this.statusBar.setAttribute("aria-label", text);
      this.statusBar.title = text;
    }
  }
  connection() {
    return this.app.loadLocalStorage(connectionKey);
  }
  async openHistory(file) {
    if (this.usesDesktopGit()) {
      try {
        const repo = await this.desktop();
        this.historyModal?.close();
        this.historyModal = new NoteHistory(this.app, file, repo, t("Git note history", "\u5355\u7BC7 Git \u5386\u53F2"));
        this.historyModal.open();
      } catch (error) {
        new import_obsidian4.Notice(error.message, 8e3);
      }
      return;
    }
    const target = this.connection();
    const token = target && this.app.secretStorage.getSecret(target.secretId);
    if (!token) {
      new import_obsidian4.Notice(t("Connect this device in Settings \u2192 Vault Branch Sync first.", "\u8BF7\u5148\u5230\u300C\u8BBE\u7F6E \u2192 Vault Branch Sync\u300D\u8FDE\u63A5\u672C\u8BBE\u5907\u3002"));
      return;
    }
    this.historyModal?.close();
    const api = this.client(target, token, fileScope(target.settings, this.app.vault.configDir));
    this.historyModal = new NoteHistory(this.app, file, api);
    this.historyModal.open();
  }
  client(target, token, scope) {
    return new GitHub(target, token, async (options) => {
      try {
        return await (0, import_obsidian4.requestUrl)(options);
      } catch {
        throw new Error(t(
          "Could not reach GitHub. You can keep editing offline and retry later.",
          "\u6682\u65F6\u8FDE\u4E0D\u4E0A GitHub\uFF0C\u53EF\u4EE5\u7EE7\u7EED\u79BB\u7EBF\u8BB0\u5F55\uFF0C\u8054\u7F51\u540E\u518D\u6B21\u540C\u6B65\u3002"
        ));
      }
    }, import_obsidian4.arrayBufferToBase64, scope);
  }
  async connect(name, branchValue, tokenValue, settings) {
    this.busy = true;
    try {
      const previous = this.connection(), repository = repositoryName(name);
      const target = { repository, branch: branchValue.trim() ? branchName(branchValue) : "" };
      const sameRepository = previous?.repository?.toLowerCase() === repository.toLowerCase();
      const token = tokenValue.trim() || sameRepository && this.app.secretStorage.getSecret(previous.secretId);
      if (!token) throw new Error(t("A token is required for this repository.", "\u8BF7\u4E3A\u8FD9\u4E2A\u4ED3\u5E93\u586B\u5199\u8BBF\u95EE\u4EE4\u724C\u3002"));
      const client = this.client(target, token, fileScope(settings, this.app.vault.configDir));
      const info = await client.repository();
      await client.head();
      target.repository = info.full_name;
      target.branch = client.branch;
      const secretId = previous?.secretId || "vault-branch-sync-" + crypto.randomUUID();
      this.app.secretStorage.setSecret(secretId, token);
      this.app.saveLocalStorage(connectionKey, { ...target, secretId, settings });
      if (!sameTarget(previous, target) || previous?.settings !== settings) {
        this.app.saveLocalStorage(baselineKey, null);
        this.app.saveLocalStorage(statusKey, null);
      }
      this.lastError = null;
      this.refreshStatus();
    } finally {
      this.busy = false;
    }
    this.scheduleReceive();
  }
  async run(send, automatic = false) {
    if (this.busy || !this.active) {
      if (!automatic && this.active) new import_obsidian4.Notice(t("A sync or connection check is already running.", "\u6B63\u5728\u540C\u6B65\u6216\u68C0\u67E5\u8FDE\u63A5\u3002"));
      return;
    }
    if (this.usesDesktopGit()) {
      if (!automatic) await this.perform(send ? "sync" : "pull");
      return;
    }
    const connection = this.connection();
    if (!connection) {
      if (!automatic) new import_obsidian4.Notice(t(
        "Open Settings \u2192 Vault Branch Sync to connect a private GitHub repository.",
        "\u8BF7\u5148\u5728\u300C\u8BBE\u7F6E \u2192 Vault Branch Sync\u300D\u8FDE\u63A5\u81EA\u5DF1\u7684 GitHub \u79C1\u6709\u4ED3\u5E93\u3002"
      ), 9e3);
      return;
    }
    this.busy = true;
    let notice;
    try {
      const token = this.app.secretStorage.getSecret(connection.secretId);
      if (!token) throw new Error(t("Reconnect in settings to restore this device's token.", "\u8BF7\u5728\u8BBE\u7F6E\u91CC\u91CD\u65B0\u8FDE\u63A5\uFF0C\u4FDD\u5B58\u672C\u8BBE\u5907\u7684\u4EE4\u724C\u3002"));
      const target = { repository: connection.repository, branch: connection.branch };
      const scope = fileScope(connection.settings, this.app.vault.configDir);
      const api = this.client(target, token, scope), adapter = vaultFiles(this.app, scope);
      if (!automatic) notice = new import_obsidian4.Notice(t("Reading branch\u2026", "\u6B63\u5728\u8BFB\u53D6\u5206\u652F\u2026"), 0);
      const show = (plan) => {
        if (!this.active) return null;
        if (automatic) return { selected: /* @__PURE__ */ new Set(), conflicts: /* @__PURE__ */ new Map() };
        return this.showReview(
          plan,
          (change) => compareNote(change, adapter, api, plan.remoteSize(change.path)),
          this.figureChoices(plan.outgoing)
        );
      };
      const manualPanel = send && !automatic;
      const review = manualPanel ? reviewSelection(show) : show;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const result = await synchronize({
            adapter,
            api,
            scope,
            target,
            send: send && !automatic,
            fastReceive: automatic,
            manualPanel,
            review,
            state: this.app.loadLocalStorage(baselineKey),
            save: (value) => this.app.saveLocalStorage(baselineKey, value),
            progress: (message) => notice?.setMessage(message)
          });
          if (result.canceled) {
            if (this.active && !automatic) new import_obsidian4.Notice(t("Sync canceled.", "\u5DF2\u53D6\u6D88\u540C\u6B65\u3002"));
            return;
          }
          const previous = this.app.loadLocalStorage(statusKey);
          const { received, sent, deferred } = result;
          const lastChecked = Date.now();
          this.app.saveLocalStorage(statusKey, {
            lastChecked,
            lastSuccess: received || sent || !deferred ? lastChecked : previous?.lastSuccess ?? null,
            received,
            sent,
            deferred,
            merged: result.merged || 0
          });
          this.lastError = null;
          this.refreshStatus();
          if (this.active && (!automatic || received || deferred && deferred !== previous?.deferred)) {
            let message = result.first ? t("First download complete", "\u9996\u6B21\u63A5\u6536\u5B8C\u6210") : t("Sync finished", "\u540C\u6B65\u5B8C\u6210");
            message += t(" \xB7 Received ", " \xB7 \u63A5\u6536 ") + received + t(", committed ", "\uFF0C\u63D0\u4EA4 ") + sent;
            if (deferred) message += t(" \xB7 Review conflicts: ", " \xB7 \u5F85\u5904\u7406\u51B2\u7A81 ") + deferred;
            if (result.merged) message += t(" \xB7 Merged ", " \xB7 \u5DF2\u5408\u5E76 ") + result.merged;
            if (result.copies) message += t(" \xB7 Local copies in Sync conflicts", " \xB7 \u672C\u673A\u526F\u672C\u5DF2\u5B58\u5165 Sync conflicts");
            new import_obsidian4.Notice(message, 8e3);
          }
          return;
        } catch (error) {
          if (!(error instanceof HeadMoved) || attempt || !this.active) throw error;
          notice?.setMessage(t("Another device pushed. Comparing again\u2026", "\u53E6\u4E00\u53F0\u8BBE\u5907\u521A\u521A\u63A8\u9001\uFF0C\u6B63\u5728\u91CD\u65B0\u6BD4\u8F83\u2026"));
        }
      }
    } catch (error) {
      this.lastError = error.message;
      this.refreshStatus();
      if (this.active && !automatic) new import_obsidian4.Notice(error.message, 1e4);
    } finally {
      notice?.hide();
      this.busy = false;
    }
  }
};
module.exports = module.exports.default;
