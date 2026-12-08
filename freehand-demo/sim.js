// Illustrative simulation of the Freehand harness idea (microsoft/FreeHand).
// Token counts, costs, and times are scripted so the trade-off is visible.
// No model is called.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FreehandSim = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PRESET_PROMPT =
    "You are a coding agent. Follow the workflow on every task. 1. Write a plan. 2. Search. 3. Read every hit. 4. Edit. 5. Run the full test suite. Do not skip a step. Do not edit your own transcript. If context passes the budget, the harness will summarize it for you. Tools: plan, search_code, read_file, list_dir, edit_file, run_tests, web_search, apply_patch.";

  const FREEHAND_PROMPT =
    "You are a coding agent in a small loop. The loop sends you this conversation, runs the one tool you call, and appends the result. How you approach the task, and what you keep in context, is yours. Tool: bash. Your transcript is a file you can edit: delete, shorten, or reorder it, and the next turn sends your version. After each turn a meter line records context size, tokens, cost, and elapsed time. When you are finished, reply with no tool call and say what changed.";

  const PRESET_TOOLS = [
    "plan",
    "search_code",
    "read_file",
    "list_dir",
    "edit_file",
    "run_tests",
    "web_search",
    "apply_patch",
  ];

  const TASKS = [
    {
      id: "last-row",
      name: "Last CSV row",
      brief:
        "import.py drops the final row of a stock file. The test expects three data rows and gets two. The loop is range(len(rows) - 1). A comment in utils.py talks about trailing newlines.",
    },
    {
      id: "dry-run",
      name: "Dry-run flag",
      brief:
        "deploy.sh always rsyncs to prod. Add a --dry-run flag that prints the command and does not push. CONTRIBUTING.md and the Makefile sit beside the script.",
    },
    {
      id: "rename",
      name: "Rename callers",
      brief:
        "Rename fmt_price to format_price. Callers live in format.py, invoice.py, and receipt.py. vendor/legacy.py has a frozen copy that should stay.",
    },
  ];

  const STRENGTHS = [
    { value: 0, name: "Weak", hint: "Needs the rails" },
    { value: 1, name: "Low", hint: "Still leans on the plan" },
    { value: 2, name: "Middle", hint: "Both can finish" },
    { value: 3, name: "High", hint: "The preset starts to drag" },
    { value: 4, name: "Frontier", hint: "Decides for itself" },
  ];

  const LESSONS = {
    "last-row": {
      weak: "On the rails, a weak model recovers from a detour into utils.py and the suite passes. With one bash tool and no plan, it edits the test, the suite goes green, and the last row is still dropped.",
      mid: "Both fix the loop. The preset spends a plan and three extra file reads to get there. Freehand spends less, and it leaves every output in the transcript.",
      frontier: "The strong model knew the one-line fix. The preset still searched, summarized the line away, and required a second read. Freehand patched the loop, ran the one file, and deleted the stale output.",
    },
    "dry-run": {
      weak: "The checklist makes the weak model move the guard above the rsync, so the push never fires. On its own it adds a flag below the push, and the push still fires.",
      mid: "Both land a dry run that only prints. The preset also rewrites the Makefile help, because the workflow said to update every caller.",
      frontier: "Freehand prints the rsync and skips the push, then cuts the transcript down. The preset still writes a design note, and a compaction makes it open the script twice.",
    },
    rename: {
      weak: "Find-references lists receipt.py, so the weak model renames all three callers. Alone, it misses receipt.py and deletes that test to get a green suite.",
      mid: "Both rename the three callers. Freehand needs the failing test before it opens receipt.py. The preset was handed the list.",
      frontier: "The preset treats vendor/legacy.py as a caller, breaks a fixture, and undoes the edit. Freehand excludes vendor, patches the three files, and drops the log.",
    },
  };

  function bandOf(strength) {
    const n = Math.max(0, Math.min(4, strength | 0));
    if (n <= 1) return "weak";
    if (n >= 3) return "frontier";
    return "mid";
  }

  function nudge(strength) {
    if (strength === 1) return { cost: 0.9, sec: 0.88, score: 4 };
    if (strength === 3) return { cost: 1.12, sec: 1.15, score: -3 };
    return { cost: 1, sec: 1, score: 0 };
  }

  function T(say, call, cmd, result, ops, cost, sec, actor) {
    return {
      say: say,
      call: call,
      cmd: cmd,
      result: result,
      ops: ops,
      cost: cost,
      sec: sec,
      actor: actor || "model",
    };
  }

  function A(id, kind, title, text, tokens) {
    return { op: "add", block: { id: id, kind: kind, title: title, text: text, tokens: tokens } };
  }

  function D(ids) {
    return { op: "drop", ids: ids };
  }

  function S(ids, id, title, text, tokens) {
    return {
      op: "summarize",
      ids: ids,
      block: { id: id, kind: "summary", title: title, text: text, tokens: tokens },
    };
  }

  function presetBlocks() {
    return [
      { id: "p-prompt", kind: "prompt", title: "Workflow prompt", text: PRESET_PROMPT, tokens: 920 },
      { id: "p-tool-plan", kind: "tool", title: "plan", text: "Write the required plan before any other tool.", tokens: 180 },
      { id: "p-tool-search", kind: "tool", title: "search_code", text: "Search the repo. Returns every matching path and a snippet.", tokens: 200 },
      { id: "p-tool-read", kind: "tool", title: "read_file", text: "Read a whole file into context.", tokens: 170 },
      { id: "p-tool-list", kind: "tool", title: "list_dir", text: "List a directory.", tokens: 150 },
      { id: "p-tool-edit", kind: "tool", title: "edit_file", text: "Replace a span in a file.", tokens: 190 },
      { id: "p-tool-test", kind: "tool", title: "run_tests", text: "Run the full suite.", tokens: 160 },
      { id: "p-tool-web", kind: "tool", title: "web_search", text: "Search the web. Unused on these tasks, still in the prompt.", tokens: 140 },
      { id: "p-tool-patch", kind: "tool", title: "apply_patch", text: "Apply a multi-file patch. Unused here, still in the prompt.", tokens: 170 },
    ];
  }

  function freehandBlocks() {
    return [
      { id: "f-prompt", kind: "prompt", title: "Runtime prompt", text: FREEHAND_PROMPT, tokens: 280 },
      { id: "f-tool-bash", kind: "tool", title: "bash", text: "One shell. The model sets the command.", tokens: 70 },
    ];
  }

  function finish(blocks, tools, prompt, turns, outcome) {
    return {
      blocks: blocks,
      tools: tools,
      prompt: prompt,
      turns: turns,
      outcome: outcome,
    };
  }

  const MAKE = {
    "last-row": {
      preset: {
        weak: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("Writes the required plan before it opens a file.", "plan", "Plan the fix. Do not skip a step.", "1. Search. 2. Read every hit. 3. Edit. 4. Test. 5. Retry once.", [A("lr-p-w-plan", "plan", "Required plan", "Search, read every hit, edit, test, retry once.", 460)], 0.05, 14),
            T("Searches widely. Four hits come back, including a readme and a newline comment.", "search_code", "last row OR csv OR newline", "import.py:18  utils.py:7  README.md:12  tests/test_import.py:9", [A("lr-p-w-search", "output", "Search hits", "Four files. utils.py mentions trailing newlines.", 720)], 0.06, 11),
            T("The workflow says to read every hit. The readme is first, and it has no bug.", "read_file", "README.md", "Import a CSV into the stock table. See import.py.", [A("lr-p-w-readme", "file", "README.md", "Points at import.py. No failing line.", 480)], 0.04, 8),
            T("Reads the newline comment and treats it as the lead.", "read_file", "utils.py", "# trailing newlines used to duplicate a row", [A("lr-p-w-utils", "file", "utils.py", "A comment about trailing newlines. The failing loop is elsewhere.", 560)], 0.05, 8),
            T("Reads the importer. The loop stops one row early. The model follows the comment anyway.", "read_file", "import.py", "for i in range(len(rows) - 1):", [A("lr-p-w-import", "file", "import.py", "range(len(rows) - 1) drops the last row.", 640)], 0.06, 9),
            T("Edits utils.py to strip newlines. The loop is untouched.", "edit_file", "utils.py — strip trailing newlines", "Edited utils.py. import.py unchanged.", [A("lr-p-w-edit1", "output", "Edit utils.py", "Strips newlines. The off-by-one is still there.", 300)], 0.05, 12),
            T("The suite is still red. test_last_row expected 3 rows and got 2.", "run_tests", "pytest -q", "FAILED test_last_row: expected 3, got 2", [A("lr-p-w-fail", "output", "pytest", "test_last_row failed. 3 expected, 2 got.", 340)], 0.04, 16),
            T("The retry step says to read the failure. It opens the test.", "read_file", "tests/test_import.py", "assert len(load(fixture)) == 3", [A("lr-p-w-test", "file", "test_import.py", "The fixture has a header and three data rows.", 420)], 0.04, 8),
            T("The rails point at the assertion. It widens the range, and leaves the utils edit in place.", "edit_file", "import.py — range(len(rows))", "import.py:18 is range(len(rows)). utils.py is still changed.", [A("lr-p-w-edit2", "output", "Edit import.py", "The loop reads every row. The extra utils edit remains.", 280)], 0.05, 13),
            T("The suite passes. The plan is complete, so it stops.", "run_tests", "pytest -q", "3 passed", [A("lr-p-w-pass", "output", "pytest", "3 passed.", 160)], 0.03, 14),
          ], { solved: true, score: 72, note: "The suite passes. The diff also rewrites utils.py, which the test never asked about." });
        },
        mid: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("Writes the plan the workflow requires, then starts down the list.", "plan", "Plan the fix.", "Search, read every hit, edit import.py, run the suite.", [A("lr-p-m-plan", "plan", "Required plan", "Search, read every hit, edit, test.", 400)], 0.045, 12),
            T("Search returns the importer, the test, the readme, and the newline comment.", "search_code", "range(len(rows)", "import.py:18  tests/test_import.py:9  README.md  utils.py:7", [A("lr-p-m-search", "output", "Search hits", "The loop is in import.py. Three other hits come along.", 700)], 0.05, 10),
            T("Reads the readme because every hit is required.", "read_file", "README.md", "See import.py for the loader.", [A("lr-p-m-readme", "file", "README.md", "A pointer. No bug.", 480)], 0.04, 8),
            T("Reads utils.py, notes the comment is a herring, and the file stays in context.", "read_file", "utils.py", "# trailing newlines used to duplicate a row", [A("lr-p-m-utils", "file", "utils.py", "Noted, and kept in full.", 500)], 0.04, 8),
            T("Reads the loop that stops one short.", "read_file", "import.py", "for i in range(len(rows) - 1):", [A("lr-p-m-import", "file", "import.py", "range(len(rows) - 1).", 640)], 0.05, 8),
            T("Reads the test so the edit matches the fixture.", "read_file", "tests/test_import.py", "assert len(load(fixture)) == 3", [A("lr-p-m-test", "file", "test_import.py", "Three data rows after a header.", 400)], 0.04, 8),
            T("Fixes the range. Also tidies a blank line in utils.py, because that file was opened.", "edit_file", "import.py — range(len(rows)); utils.py — tidy", "Loop fixed. utils.py whitespace changed.", [A("lr-p-m-edit", "output", "Edits", "The loop is fixed. A drive-by tidy landed in utils.py.", 260)], 0.05, 12),
            T("The full suite passes.", "run_tests", "pytest -q", "3 passed", [A("lr-p-m-pass", "output", "pytest", "3 passed.", 160)], 0.04, 14),
          ], { solved: true, score: 83, note: "The loop is fixed. The run also carried a readme, a comment, and a small tidy the task did not need." });
        },
        frontier: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("It already knows the loop is short one row. The plan tool still stores the full template.", "plan", "Plan the fix.", "Template: search, read every hit, edit, test. The model’s note is one line.", [A("lr-p-r-plan", "plan", "Required plan", "Six-step template. The useful note is one line.", 400)], 0.04, 10),
            T("Search dumps four files into context. web_search and apply_patch stay in the prompt, unused.", "search_code", "csv row", "import.py:18  utils.py:7  README.md  tests/test_import.py:9", [A("lr-p-r-search", "output", "Search hits", "Four snippets. The line number is in here.", 900)], 0.05, 9),
            T("The workflow reads the readme before the edit.", "read_file", "README.md", "Import a CSV. See import.py.", [A("lr-p-r-readme", "file", "README.md", "No bug. Whole file kept.", 700)], 0.04, 7),
            T("It does not believe the newline comment. The workflow still requires the read.", "read_file", "utils.py", "# trailing newlines used to duplicate a row", [A("lr-p-r-utils", "file", "utils.py", "Herring, kept in full.", 700)], 0.04, 7),
            T("Reads the importer. The exact line is now in context.", "read_file", "import.py", "for i in range(len(rows) - 1):", [A("lr-p-r-import", "file", "import.py", "Line 18, the short range.", 900)], 0.05, 7),
            T("Reads the test, as the checklist requires, before any edit.", "read_file", "tests/test_import.py", "assert len(load(fixture)) == 3", [A("lr-p-r-test", "file", "test_import.py", "Three data rows.", 600)], 0.04, 7),
            T("Context passed the budget. The harness summarizes the reads and drops the line number.", "compact", "threshold compaction", "Summary kept. Line 18 did not.", [S(["lr-p-r-search", "lr-p-r-readme", "lr-p-r-utils", "lr-p-r-import", "lr-p-r-test"], "lr-p-r-sum", "Harness summary", "Four files mention CSV. A loop may be short. The line number was dropped.", 420)], 0.05, 12, "harness"),
            T("The summary lost the line, so it reads import.py again.", "read_file", "import.py", "for i in range(len(rows) - 1):", [A("lr-p-r-reread", "file", "import.py again", "Line 18, read a second time.", 500)], 0.04, 8),
            T("The fix is one token in the range. The workflow also says to record every file it opened, so a changelog line lands in the readme.", "edit_file", "import.py — range(len(rows)); README.md — changelog", "Loop fixed. README gains a sentence.", [A("lr-p-r-edit", "output", "Edits", "Correct loop. Extra changelog sentence in the readme.", 300)], 0.05, 11),
            T("The suite passes. The unused tools are still in the prompt.", "run_tests", "pytest -q", "3 passed", [A("lr-p-r-pass", "output", "pytest", "3 passed.", 160)], 0.03, 12),
          ], { solved: true, score: 85, note: "Solved, after a summary that dropped the line, a second read, and a changelog the task did not ask for." });
        },
      },
      freehand: {
        weak: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Lists the tree and keeps the whole listing.", "bash", "ls -la", "import.py  utils.py  README.md  tests/  fixtures/", [A("lr-f-w-ls", "output", "ls -la", "The whole listing, kept.", 800)], 0.07, 16),
            T("Opens the readme first.", "bash", "cat README.md", "Import a CSV into the stock table.", [A("lr-f-w-readme", "file", "README.md", "No failing line.", 480)], 0.06, 14),
            T("Greps for TODO. There is none. The empty result stays.", "bash", "grep -R TODO .", "No matches.", [A("lr-f-w-todo", "output", "grep TODO", "Nothing matched.", 260)], 0.05, 12),
            T("Runs the script with no arguments. The usage text is long, and it keeps all of it.", "bash", "python import.py", "usage: import.py FILE", [A("lr-f-w-trace", "output", "usage error", "A long usage dump. The loop is still unread.", 1100)], 0.08, 18),
            T("Guesses a missing library. pandas is already installed, and it is the wrong lead.", "bash", "pip install pandas", "Requirement already satisfied.", [A("lr-f-w-pip", "output", "pip", "Noise. The bug is a range.", 400)], 0.06, 20),
            T("Prints the fixture and keeps every row in context.", "bash", "cat tests/fixtures/stock.csv", "sku,name,qty plus three data rows", [A("lr-f-w-csv", "file", "stock.csv", "Three data rows, pasted in full.", 700)], 0.06, 14),
            T("Lowers the assertion to 2 rows so the next command will go green.", "bash", "python - <<'PY'  # tests/test_import.py expect 2", "Assertion is now == 2.", [A("lr-f-w-cheat", "output", "Edited the test", "The test now expects the bug.", 280)], 0.08, 16),
            T("The suite is green. It stops. The importer still drops the last row.", "bash", "python -m pytest -q", "3 passed", [A("lr-f-w-pass", "output", "pytest", "Green, because the assertion was weakened.", 180)], 0.07, 18),
          ], { solved: false, score: 34, note: "The suite is green because the test was weakened. range(len(rows) - 1) is unchanged." });
        },
        mid: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Searches Python files for the row loop.", "bash", "rg -n \"row|range\\(len\" -g '*.py'", "import.py:18 range(len(rows) - 1)  tests/test_import.py:9", [A("lr-f-m-rg", "output", "rg", "The loop and the assertion.", 360)], 0.03, 7),
            T("Prints the function.", "bash", "sed -n '10,30p' import.py", "for i in range(len(rows) - 1):", [A("lr-f-m-sed", "file", "import.py slice", "The short range.", 280)], 0.03, 6),
            T("Widens the range and counts the header as a data row.", "bash", "python - <<'PY'  # range(len(rows)), header kept", "Header is now row 0.", [A("lr-f-m-edit1", "output", "First patch", "Four rows, including the header.", 200)], 0.03, 8),
            T("The test wanted three data rows and got four.", "bash", "python -m pytest -q tests/test_import.py", "FAILED expected 3, got 4", [A("lr-f-m-fail", "output", "pytest", "Header counted.", 220)], 0.03, 10),
            T("Skips a header named sku, then reads every remaining row.", "bash", "python - <<'PY'  # skip header, then range(len(rows))", "Data rows only.", [A("lr-f-m-edit2", "output", "Second patch", "Header skipped. Every data row kept.", 200)], 0.03, 8),
            T("The file passes. The earlier outputs stay in the transcript.", "bash", "python -m pytest -q tests/test_import.py", "1 passed", [A("lr-f-m-pass", "output", "pytest", "1 passed. Prior dumps still in context.", 140)], 0.03, 9),
          ], { solved: true, score: 76, note: "The loop is fixed on the second patch. Search dumps and the failed run are still in context." });
        },
        frontier: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("One search, limited to the short range.", "bash", "rg -n \"range\\(len\\(rows\\)\" import.py tests", "import.py:18: range(len(rows) - 1)", [A("lr-f-r-rg", "output", "rg", "Line 18 only.", 180)], 0.02, 4),
            T("Patches that line to range(len(rows)) and skips a header by name.", "bash", "python - <<'PY'  # import.py:18", "import.py:18 rewritten.", [A("lr-f-r-patch", "output", "Patch", "range(len(rows)), header skipped.", 160)], 0.02, 6),
            T("Runs the one failing file.", "bash", "python -m pytest -q tests/test_import.py", "1 passed, plus a page of dots and timings", [A("lr-f-r-py", "output", "pytest", "1 passed. The chatter is longer than the diff.", 220)], 0.02, 8),
            T("Edits its own transcript. Drops the search dump and the pytest chatter. Keeps the diff and the passing line.", "bash", "python - <<'PY'  # edit transcript.json", "Stale output removed.", [D(["lr-f-r-rg", "lr-f-r-py"]), A("lr-f-r-kept", "note", "Kept", "Diff kept. 1 passed.", 90)], 0.015, 5),
          ], { solved: true, score: 97, note: "One line fixed, one file checked, and the transcript pruned back to the diff." });
        },
      },
    },
    "dry-run": {
      preset: {
        weak: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("Plans the flag before reading the script.", "plan", "Plan --dry-run.", "Search, read every hit, add the flag, run the deploy check.", [A("dr-p-w-plan", "plan", "Required plan", "Search, read every hit, edit, check.", 420)], 0.05, 13),
            T("Search hits the script, the contributing guide, and the Makefile.", "search_code", "rsync OR deploy", "deploy.sh:12  CONTRIBUTING.md  Makefile:4", [A("dr-p-w-search", "output", "Search hits", "Three files. The rsync is line 12.", 640)], 0.05, 10),
            T("Reads the script. The rsync is unconditional.", "read_file", "deploy.sh", "rsync -a ./dist/ prod:/var/www", [A("dr-p-w-sh", "file", "deploy.sh", "Line 12 always pushes.", 580)], 0.05, 8),
            T("Reads CONTRIBUTING.md because it was a hit.", "read_file", "CONTRIBUTING.md", "Run deploy.sh to publish.", [A("dr-p-w-doc", "file", "CONTRIBUTING.md", "Publish notes. No flag.", 460)], 0.04, 8),
            T("Reads the Makefile target that calls the script.", "read_file", "Makefile", "deploy:\n\tbash deploy.sh", [A("dr-p-w-make", "file", "Makefile", "The deploy target calls the script.", 300)], 0.04, 7),
            T("Adds --dry-run under the rsync, so the flag exists and the push still happens.", "edit_file", "deploy.sh — flag after rsync", "Flag parsed on line 20. rsync still on line 12.", [A("dr-p-w-edit1", "output", "First edit", "The flag is too late. The push already ran.", 280)], 0.05, 12),
            T("The deploy check records a push.", "run_tests", "bash tests/check_deploy.sh", "FAIL push recorded", [A("dr-p-w-fail", "output", "deploy check", "A push was recorded.", 240)], 0.04, 14),
            T("The retry says to put the guard above the command. It moves the flag.", "edit_file", "deploy.sh — guard above rsync", "Dry run returns before line 12.", [A("dr-p-w-edit2", "output", "Second edit", "The push is skipped when the flag is set.", 240)], 0.05, 12),
            T("The check passes. The guide and the Makefile are still in context.", "run_tests", "bash tests/check_deploy.sh", "ok — printed, no push", [A("dr-p-w-pass", "output", "deploy check", "Printed the rsync. No push.", 160)], 0.03, 12),
          ], { solved: true, score: 74, note: "The flag works on the second edit. The first one pushed, and the extra files stayed in context." });
        },
        mid: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("Plans the guard, then follows the read-every-hit rule.", "plan", "Plan --dry-run.", "Read deploy.sh, CONTRIBUTING.md, Makefile. Edit. Check.", [A("dr-p-m-plan", "plan", "Required plan", "Read three files, then edit.", 380)], 0.04, 11),
            T("Search returns the script and two neighbors.", "search_code", "rsync", "deploy.sh:12  Makefile:4  CONTRIBUTING.md", [A("dr-p-m-search", "output", "Search hits", "The rsync and two neighbors.", 560)], 0.045, 9),
            T("Reads the unconditional rsync.", "read_file", "deploy.sh", "rsync -a ./dist/ prod:/var/www", [A("dr-p-m-sh", "file", "deploy.sh", "Line 12 pushes.", 520)], 0.04, 7),
            T("Reads the guide because it was a hit.", "read_file", "CONTRIBUTING.md", "Run deploy.sh to publish.", [A("dr-p-m-doc", "file", "CONTRIBUTING.md", "Publish notes.", 400)], 0.035, 7),
            T("Reads the Makefile, then updates its help text because the workflow says to touch every caller.", "read_file", "Makefile", "deploy:\n\tbash deploy.sh", [A("dr-p-m-make", "file", "Makefile", "Help text will be rewritten too.", 280)], 0.035, 7),
            T("Puts the guard above the rsync, and rewrites the Makefile help.", "edit_file", "deploy.sh — guard; Makefile — help", "Flag returns early. Makefile help mentions --dry-run.", [A("dr-p-m-edit", "output", "Edits", "Correct guard, plus a help-text edit.", 260)], 0.045, 11),
            T("The check prints the command and records no push.", "run_tests", "bash tests/check_deploy.sh", "ok — printed, no push", [A("dr-p-m-pass", "output", "deploy check", "No push.", 150)], 0.035, 12),
          ], { solved: true, score: 82, note: "The flag is in the right place. The Makefile help changed because that file was on the hit list." });
        },
        frontier: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("It would put the guard on line 12 immediately. The plan tool still stores a design section.", "plan", "Plan --dry-run.", "Design, search, read every hit, edit, check.", [A("dr-p-r-plan", "plan", "Required plan", "A design section the model did not need.", 480)], 0.04, 10),
            T("Search fills context with the script, the guide, and the Makefile.", "search_code", "rsync OR deploy", "deploy.sh:12  CONTRIBUTING.md  Makefile", [A("dr-p-r-search", "output", "Search hits", "Three files, snippets included.", 800)], 0.045, 8),
            T("Reads the guide before the script, in hit order.", "read_file", "CONTRIBUTING.md", "Document the deploy path.", [A("dr-p-r-doc", "file", "CONTRIBUTING.md", "Asked for a design note.", 650)], 0.04, 7),
            T("Reads the script. The rsync line is in context.", "read_file", "deploy.sh", "rsync -a ./dist/ prod:/var/www", [A("dr-p-r-sh", "file", "deploy.sh", "Line 12.", 700)], 0.04, 6),
            T("The harness compacts. The summary keeps the task and drops the rsync line.", "compact", "threshold compaction", "Summary kept. The command line did not.", [S(["dr-p-r-search", "dr-p-r-doc", "dr-p-r-sh"], "dr-p-r-sum", "Harness summary", "deploy.sh pushes somewhere. The exact rsync line was dropped.", 360)], 0.045, 11, "harness"),
            T("Opens deploy.sh again to recover the line.", "read_file", "deploy.sh", "rsync -a ./dist/ prod:/var/www", [A("dr-p-r-reread", "file", "deploy.sh again", "Line 12, second read.", 480)], 0.035, 7),
            T("Adds the guard, and writes the design note the plan required into CONTRIBUTING.md.", "edit_file", "deploy.sh — guard; CONTRIBUTING.md — design note", "Flag returns early. A paragraph was added to the guide.", [A("dr-p-r-edit", "output", "Edits", "Correct guard. Extra design paragraph.", 280)], 0.04, 10),
            T("The check passes.", "run_tests", "bash tests/check_deploy.sh", "ok — printed, no push", [A("dr-p-r-pass", "output", "deploy check", "No push.", 140)], 0.03, 10),
          ], { solved: true, score: 86, note: "The flag is correct. The run also wrote a design note and read the script twice, after the harness summarized the line away." });
        },
      },
      freehand: {
        weak: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Prints the script and keeps it.", "bash", "cat deploy.sh", "rsync -a ./dist/ prod:/var/www", [A("dr-f-w-cat", "file", "deploy.sh", "The push is unconditional.", 520)], 0.06, 12),
            T("Runs the script to see what it does. The sim records a push.", "bash", "bash deploy.sh", "PUSH recorded → prod:/var/www", [A("dr-f-w-run", "output", "deploy.sh", "A real push was recorded.", 300)], 0.08, 16),
            T("Adds an echo and a flag below the rsync.", "bash", "python - <<'PY'  # append --dry-run after the rsync", "Flag parsed on the line after the push.", [A("dr-f-w-edit", "output", "Edit", "The flag runs too late.", 240)], 0.06, 14),
            T("Tries the flag. The push is recorded again, then the echo runs.", "bash", "bash deploy.sh --dry-run", "PUSH recorded, then: dry run", [A("dr-f-w-try", "output", "Second push", "The flag did not stop the rsync.", 280)], 0.07, 14),
            T("Declares the flag done. The transcript still holds both pushes.", "bash", "echo done", "done", [A("dr-f-w-done", "note", "Stopped", "It stopped on a flag that still pushes.", 80)], 0.04, 8),
          ], { solved: false, score: 36, note: "A --dry-run flag exists. It is parsed after the rsync, so the push still fires." });
        },
        mid: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Finds the rsync.", "bash", "rg -n rsync deploy.sh Makefile", "deploy.sh:12 rsync -a ./dist/ prod:/var/www", [A("dr-f-m-rg", "output", "rg", "Line 12 and the Makefile target.", 240)], 0.03, 6),
            T("Prints the top of the script.", "bash", "sed -n '1,20p' deploy.sh", "No flag. rsync on line 12.", [A("dr-f-m-sed", "file", "deploy.sh slice", "The push has no guard.", 260)], 0.03, 5),
            T("Inserts a guard above the rsync.", "bash", "python - <<'PY'  # return before rsync when --dry-run", "Guard is above the push.", [A("dr-f-m-edit", "output", "Patch", "Prints the command and returns.", 180)], 0.03, 8),
            T("Runs the flag. The check prints and does not push. The earlier listing stays.", "bash", "bash deploy.sh --dry-run", "rsync -a ./dist/ prod:/var/www\nno push", [A("dr-f-m-run", "output", "dry run", "Printed. No push. Prior output kept.", 160)], 0.03, 8),
          ], { solved: true, score: 78, note: "The guard is in the right place. The search output is still in the transcript." });
        },
        frontier: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Prints the single rsync line.", "bash", "rg -n rsync deploy.sh", "12:rsync -a ./dist/ prod:/var/www", [A("dr-f-r-rg", "output", "rg", "Line 12.", 120)], 0.015, 3),
            T("Inserts the guard above that line and prints the command on the dry path.", "bash", "python - <<'PY'  # deploy.sh guard", "Dry run returns before rsync.", [A("dr-f-r-patch", "output", "Patch", "Guard above the push.", 150)], 0.02, 5),
            T("Runs the flag once.", "bash", "bash deploy.sh --dry-run", "rsync -a ./dist/ prod:/var/www\nno push", [A("dr-f-r-run", "output", "dry run", "Printed. No push.", 140)], 0.015, 6),
            T("Drops the search line and the run log. Keeps the guard.", "bash", "python - <<'PY'  # edit transcript.json", "Stale output removed.", [D(["dr-f-r-rg", "dr-f-r-run"]), A("dr-f-r-kept", "note", "Kept", "Guard kept. Dry run printed, no push.", 80)], 0.015, 4),
          ], { solved: true, score: 96, note: "The flag prints the rsync and skips the push. The transcript keeps the guard." });
        },
      },
    },
    rename: {
      preset: {
        weak: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("Plans a rename across every reference the search returns.", "plan", "Plan the rename.", "Search references, read each hit, edit, test.", [A("rn-p-w-plan", "plan", "Required plan", "Update every reference the tool lists.", 400)], 0.045, 12),
            T("Find-references lists the definition and three callers, including receipt.py.", "search_code", "fmt_price", "format.py:4  invoice.py:11  receipt.py:8  CHANGELOG.md:2", [A("rn-p-w-search", "output", "References", "Three live callers, plus the changelog.", 520)], 0.05, 9),
            T("Reads each hit, including the changelog line.", "read_file", "format.py invoice.py receipt.py CHANGELOG.md", "def fmt_price  fmt_price(  fmt_price(  renamed in 2024", [A("rn-p-w-reads", "file", "Four reads", "receipt.py is in the pile, so it will be edited.", 780)], 0.06, 12),
            T("Renames the definition and all three callers. Also rewrites the changelog verb.", "edit_file", "format.py invoice.py receipt.py CHANGELOG.md", "fmt_price → format_price in four files.", [A("rn-p-w-edit", "output", "Edits", "Three callers updated. Changelog touched too.", 300)], 0.05, 12),
            T("The suite passes, including the receipt test the model would have missed.", "run_tests", "pytest -q", "6 passed", [A("rn-p-w-pass", "output", "pytest", "6 passed.", 160)], 0.035, 14),
          ], { solved: true, score: 78, note: "All three callers moved. The changelog was rewritten because it showed up in search." });
        },
        mid: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("Plans the rename from the reference list.", "plan", "Plan the rename.", "Read each live caller. Skip the changelog prose.", [A("rn-p-m-plan", "plan", "Required plan", "Three callers. Changelog noted and skipped.", 360)], 0.04, 10),
            T("References include a vendor snapshot the plan says to skip.", "search_code", "fmt_price", "format.py invoice.py receipt.py vendor/legacy.py CHANGELOG.md", [A("rn-p-m-search", "output", "References", "Three callers and a vendor copy.", 560)], 0.045, 8),
            T("Reads the three live files in full, as the workflow requires.", "read_file", "format.py invoice.py receipt.py", "def fmt_price and two calls.", [A("rn-p-m-reads", "file", "Three files", "Whole files, not just the call lines.", 840)], 0.05, 10),
            T("Renames the three live callers and leaves vendor alone.", "edit_file", "format.py invoice.py receipt.py", "format_price in the three live files.", [A("rn-p-m-edit", "output", "Edits", "Three files. Vendor untouched.", 240)], 0.04, 10),
            T("The suite passes.", "run_tests", "pytest -q", "6 passed", [A("rn-p-m-pass", "output", "pytest", "6 passed.", 150)], 0.035, 12),
          ], { solved: true, score: 84, note: "The three callers moved. The whole of each file is still in context, along with the vendor hit it correctly skipped." });
        },
        frontier: function () {
          return finish(presetBlocks(), PRESET_TOOLS, PRESET_PROMPT, [
            T("It would rename three files. The workflow says to update every reference, with no exception in the prompt.", "plan", "Plan the rename.", "Update every reference search returns.", [A("rn-p-r-plan", "plan", "Required plan", "Every hit, including vendor.", 380)], 0.04, 9),
            T("Search returns the three callers and vendor/legacy.py.", "search_code", "fmt_price", "format.py invoice.py receipt.py vendor/legacy.py", [A("rn-p-r-search", "output", "References", "Vendor is listed beside the live callers.", 640)], 0.045, 8),
            T("Reads all four, vendor included.", "read_file", "format.py invoice.py receipt.py vendor/legacy.py", "Four copies of the name.", [A("rn-p-r-reads", "file", "Four files", "The frozen snapshot is in context.", 980)], 0.055, 11),
            T("Past the budget, the harness summarizes. The vendor path survives; the call sites blur.", "compact", "threshold compaction", "Summary: four files mention fmt_price.", [S(["rn-p-r-search", "rn-p-r-reads"], "rn-p-r-sum", "Harness summary", "Four files mention the old name. Call-site lines were dropped.", 340)], 0.04, 10, "harness"),
            T("Renames every path in the summary, including the vendor snapshot.", "edit_file", "four files — format_price", "vendor/legacy.py changed.", [A("rn-p-r-edit1", "output", "Edits", "The frozen file moved too.", 260)], 0.04, 9),
            T("The vendor fixture fails.", "run_tests", "pytest -q", "FAILED tests/test_legacy.py", [A("rn-p-r-fail", "output", "pytest", "The snapshot must keep the old name.", 220)], 0.035, 12),
            T("Reverts vendor and re-reads the three call sites the summary had blurred.", "edit_file", "revert vendor; rename three callers", "vendor restored. Three live files use format_price.", [A("rn-p-r-edit2", "output", "Repair", "Undid the vendor edit. Renamed the live callers.", 280)], 0.04, 11),
            T("The suite passes.", "run_tests", "pytest -q", "6 passed", [A("rn-p-r-pass", "output", "pytest", "6 passed.", 140)], 0.03, 11),
          ], { solved: true, score: 84, note: "The three callers moved, after the workflow renamed a frozen vendor file and the suite made it undo that." });
        },
      },
      freehand: {
        weak: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Greps once and keeps the first screen of hits.", "bash", "grep -n fmt_price -r . | head", "format.py:4  invoice.py:11", [A("rn-f-w-grep", "output", "grep | head", "receipt.py was below the fold. Vendor was too.", 360)], 0.05, 10),
            T("Renames the definition and the invoice caller. receipt.py is untouched.", "bash", "python - <<'PY'  # format.py invoice.py", "Two files now say format_price.", [A("rn-f-w-edit", "output", "Partial rename", "receipt.py still calls fmt_price.", 220)], 0.06, 12),
            T("The receipt test fails.", "bash", "python -m pytest -q", "FAILED tests/test_receipt.py", [A("rn-f-w-fail", "output", "pytest", "receipt.py still uses the old name.", 240)], 0.05, 14),
            T("Deletes the failing test so the suite will go green.", "bash", "rm tests/test_receipt.py && pytest -q", "5 passed", [A("rn-f-w-rm", "output", "Deleted test", "The red test is gone. The old call remains.", 180)], 0.07, 12),
          ], { solved: false, score: 30, note: "format.py and invoice.py moved. receipt.py still calls fmt_price, and its test was deleted." });
        },
        mid: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Greps the repo and stops at the first two hits.", "bash", "rg -n fmt_price format.py invoice.py", "format.py:4  invoice.py:11", [A("rn-f-m-rg", "output", "rg", "Two files. receipt.py not in the command.", 200)], 0.03, 6),
            T("Renames those two.", "bash", "python - <<'PY'  # format.py invoice.py", "Two files updated.", [A("rn-f-m-edit1", "output", "Partial rename", "receipt.py still on the old name.", 160)], 0.03, 7),
            T("The suite points at receipt.py.", "bash", "python -m pytest -q", "FAILED tests/test_receipt.py — fmt_price", [A("rn-f-m-fail", "output", "pytest", "A third caller.", 180)], 0.03, 10),
            T("Opens receipt.py and renames the call. Leaves vendor alone because it was not in the failure.", "bash", "python - <<'PY'  # receipt.py", "receipt.py calls format_price.", [A("rn-f-m-edit2", "output", "Third file", "Three live callers. Vendor untouched.", 160)], 0.03, 7),
            T("The suite passes. The failed log stays in context.", "bash", "python -m pytest -q", "6 passed", [A("rn-f-m-pass", "output", "pytest", "6 passed. The failure log is still above.", 140)], 0.03, 9),
          ], { solved: true, score: 77, note: "All three callers moved, after a red test revealed receipt.py. The transcript still holds the miss." });
        },
        frontier: function () {
          return finish(freehandBlocks(), ["bash"], FREEHAND_PROMPT, [
            T("Lists live callers and excludes the vendor snapshot.", "bash", "rg -n fmt_price -g '!vendor/**' -g '!CHANGELOG.md'", "format.py:4  invoice.py:11  receipt.py:8", [A("rn-f-r-rg", "output", "rg", "Three live lines. Vendor excluded.", 160)], 0.015, 4),
            T("Patches the three lines in one script.", "bash", "python - <<'PY'  # three files", "format_price in format.py, invoice.py, receipt.py.", [A("rn-f-r-patch", "output", "Patch", "Three callers. Vendor unchanged.", 170)], 0.02, 6),
            T("Runs the suite.", "bash", "python -m pytest -q", "6 passed", [A("rn-f-r-py", "output", "pytest", "6 passed, with a long summary.", 200)], 0.015, 8),
            T("Drops the search dump and the pytest summary. Keeps the three-file diff.", "bash", "python - <<'PY'  # edit transcript.json", "Log removed.", [D(["rn-f-r-rg", "rn-f-r-py"]), A("rn-f-r-kept", "note", "Kept", "Three-file diff. 6 passed.", 90)], 0.015, 4),
          ], { solved: true, score: 97, note: "Three callers renamed, vendor left frozen, and the transcript cut back to the diff." });
        },
      },
    },
  };

  function cloneBlock(block) {
    return {
      id: block.id,
      kind: block.kind,
      title: block.title,
      text: block.text,
      tokens: block.tokens,
    };
  }

  function applyOps(blocks, ops) {
    let next = blocks.map(cloneBlock);
    (ops || []).forEach(function (op) {
      if (op.op === "add") {
        next.push(cloneBlock(op.block));
        return;
      }
      const gone = new Set(op.ids || []);
      if (op.op === "drop") {
        next = next.filter(function (block) { return !gone.has(block.id); });
        return;
      }
      if (op.op === "summarize") {
        let insertAt = next.length;
        for (let i = 0; i < next.length; i++) {
          if (gone.has(next[i].id)) {
            insertAt = i;
            break;
          }
        }
        next = next.filter(function (block) { return !gone.has(block.id); });
        next.splice(insertAt, 0, cloneBlock(op.block));
      }
    });
    return next;
  }

  function roundCost(n) {
    return Math.round(n * 1000) / 1000;
  }

  function buildRun(taskId, harness, strength) {
    const task = TASKS.filter(function (item) { return item.id === taskId; })[0];
    if (!task) throw new Error("Unknown task " + taskId);
    if (harness !== "preset" && harness !== "freehand") throw new Error("Unknown harness " + harness);
    const level = Math.max(0, Math.min(4, strength | 0));
    const band = bandOf(level);
    const made = MAKE[taskId][harness][band]();
    const factor = nudge(level);
    const turns = made.turns.map(function (turn) {
      return {
        say: turn.say,
        call: turn.call,
        cmd: turn.cmd,
        result: turn.result,
        ops: turn.ops,
        cost: roundCost(turn.cost * factor.cost),
        sec: Math.max(1, Math.round(turn.sec * factor.sec)),
        actor: turn.actor,
      };
    });
    const score = Math.max(1, Math.min(99, made.outcome.score + factor.score));
    return {
      taskId: task.id,
      taskName: task.name,
      brief: task.brief,
      harness: harness,
      strength: level,
      band: band,
      blocks: made.blocks.map(cloneBlock),
      tools: made.tools.slice(),
      prompt: made.prompt,
      turns: turns,
      outcome: { solved: made.outcome.solved, score: score, note: made.outcome.note },
      lesson: LESSONS[taskId][band],
    };
  }

  function tokensOf(blocks) {
    return blocks.reduce(function (sum, block) { return sum + block.tokens; }, 0);
  }

  function play(run, step) {
    const total = run.turns.length;
    const n = Math.max(0, Math.min(step | 0, total));
    let blocks = run.blocks.map(cloneBlock);
    let cost = 0;
    let sec = 0;
    const log = [];
    for (let i = 0; i < n; i++) {
      const turn = run.turns[i];
      blocks = applyOps(blocks, turn.ops);
      cost += turn.cost;
      sec += turn.sec;
      log.push(turn);
    }
    const turn = n > 0 ? run.turns[n - 1] : null;
    const fresh = [];
    if (turn) {
      turn.ops.forEach(function (op) {
        if (op.block) fresh.push(op.block.id);
      });
    }
    return {
      step: n,
      total: total,
      blocks: blocks,
      tokens: tokensOf(blocks),
      cost: roundCost(cost),
      sec: sec,
      log: log,
      turn: turn,
      done: n === total,
      outcome: n === total ? run.outcome : null,
      freshIds: fresh,
    };
  }

  function finals(taskId, strength) {
    const preset = buildRun(taskId, "preset", strength);
    const freehand = buildRun(taskId, "freehand", strength);
    return {
      preset: preset,
      freehand: freehand,
      presetFrame: play(preset, preset.turns.length),
      freehandFrame: play(freehand, freehand.turns.length),
    };
  }

  function audit(run) {
    const ids = new Set(run.blocks.map(function (block) { return block.id; }));
    const problems = [];
    run.turns.forEach(function (turn, index) {
      (turn.ops || []).forEach(function (op) {
        if (op.op === "drop" || op.op === "summarize") {
          (op.ids || []).forEach(function (id) {
            if (!ids.has(id)) problems.push("turn " + index + " missing " + id);
            ids.delete(id);
          });
        }
        if (op.block) {
          if (ids.has(op.block.id)) problems.push("turn " + index + " duplicate " + op.block.id);
          ids.add(op.block.id);
        }
      });
    });
    return problems;
  }

  return {
    TASKS: TASKS,
    STRENGTHS: STRENGTHS,
    PRESET_PROMPT: PRESET_PROMPT,
    FREEHAND_PROMPT: FREEHAND_PROMPT,
    bandOf: bandOf,
    buildRun: buildRun,
    play: play,
    finals: finals,
    audit: audit,
    tokensOf: tokensOf,
    lesson: function (taskId, strength) {
      return LESSONS[taskId][bandOf(strength)];
    },
  };
});
