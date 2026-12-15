# S01 — Workspaces, safe import, and workspace file editing

Feature: FEAT-0001-beez-learning-platform · Stories: S1, S2, S8 · Owner role: Spec Writer

## Criteria

| AC | Criterion (quoted from PRD) | Rules |
|---|---|---|
| AC01_01 | "User can create a new named workspace from Workspace hub; Beez initializes a workspace directory with MISSION.md, NOTES.md, RESOURCES.md, REVIEW.md, lessons/, learning-records/, and reference/." | R01_01, R01_02 |
| AC01_02 | "New workspace flow captures Why, Success looks like, Constraints, and Out of scope following MISSION-FORMAT.md; when AI is reachable, an optional 'Refine mission with AI' step challenges vague goals before saving." | R01_03, R01_04 |
| AC01_03 | "User can switch between multiple workspaces from Workspace hub, and all views (Today's session, Lesson library & generator, Progress dashboard, Workspace files & review tracker) immediately reflect the active workspace." | R01_05 |
| AC01_04 | "Empty state is shown on first launch when no workspaces exist, offering both 'Create workspace' and 'Import existing /teach workspace'." | R01_06 |
| AC02_01 | "User can select a local directory (including /Users/sambalicious/Desktop/devops/road-to-devops) from Workspace hub; Beez copies the workspace into its managed local workspace directory and never writes to, renames, or deletes any file in the source directory (verifiable via directory mtime/checksum comparison)." | R01_07, R01_08 |
| AC02_02 | "Import parses MISSION.md, NOTES.md (including ## Session log dated entries), RESOURCES.md, REVIEW.md (tolerating real-world table variations such as extra separator columns, blank lines, and ✅ done rows in ## Active items or ## Retired items), learning-records/*.md, lessons/*.html, and reference/* (including reference/GLOSSARY.md or root GLOSSARY.md)." | R01_09, R01_10 |
| AC02_03 | "Imported workspace displays an import summary (counts of lessons, learning records, active/due/retired review items, and session log entries) and opens cleanly in Workspace files & review tracker and Progress dashboard." | R01_11 |
| AC02_04 | "If the chosen folder is unreadable due to OS permissions (permission state) or lacks recognizable /teach structure (error state), Beez surfaces a clear actionable message without creating a corrupt workspace." | R01_12, R01_13 |
| AC08_01 | "Workspace files & review tracker lets the user browse, read, and manually edit MISSION.md, NOTES.md, RESOURCES.md, REVIEW.md, learning-records/*.md, and reference/*, saving directly to the workspace files on disk and re-indexing SQLite on save." | R01_14, R01_15 |

## Rules

| ID | Rule | AC | Cases |
|---|---|---|---|
| R01_01 | Creating a named workspace initializes a managed directory containing mission, notes, resources, review, lessons, learning-records, and reference entries | AC01_01 | S01_001, S01_002, S01_003 |
| R01_02 | Duplicate workspace names are rejected or disambiguated without overwriting an existing managed workspace | AC01_01 | S01_004 |
| R01_03 | Creating a workspace saves Why, Success looks like, Constraints, and Out of scope into the managed mission file offline without requiring AI | AC01_02 | S01_001, S01_005 |
| R01_04 | Refining a mission with AI challenges vague goals when reachable and degrades cleanly without blocking save when AI is offline or fails | AC01_02 | S01_006, S01_007 |
| R01_05 | Switching the active workspace immediately updates Today's session, Lesson library, Progress dashboard, and Workspace files to the selected workspace | AC01_03 | S01_008, S01_009 |
| R01_06 | First launch with zero workspaces renders the empty state with Create workspace and Import existing workspace actions | AC01_04 | S01_010 |
| R01_07 | Importing a local folder copies only recognized teach files into a managed workspace directory and leaves the source directory bit-for-bit untouched | AC02_01 | S01_011, S01_012, S01_013 |
| R01_08 | Re-importing the same source directory creates a separate managed copy or rejects cleanly without mutating the source or corrupting the existing copy | AC02_01 | S01_014 |
| R01_09 | Import parses real-world review tables with extra separator columns, blank lines, and done rows in active or retired sections without dropping items | AC02_02 | S01_011, S01_015 |
| R01_10 | Import detects glossary files in either the reference folder or workspace root and parses session log entries from notes | AC02_02 | S01_011, S01_016 |
| R01_11 | Successful import displays counts of lessons, learning records, active/due/retired review items, and session log entries and opens the workspace cleanly | AC02_03 | S01_011, S01_017 |
| R01_12 | Selecting an unreadable folder shows the permission error state and leaves no partial workspace on disk | AC02_04 | S01_018 |
| R01_13 | Selecting a folder without recognizable teach structure shows an actionable error and leaves no partial workspace on disk | AC02_04 | S01_019 |
| R01_14 | Editing and saving a managed Markdown file writes atomically to disk and re-indexes derived SQLite state even when AI is offline | AC08_01 | S01_020, S01_021, S01_022 |
| R01_15 | File read and write requests reject path traversal, symlinks escaping the managed workspace, and oversized files | AC08_01 | S01_023, S01_024 |

## Cases

| ID | Path | Title | Setup | Action | Expected |
|---|---|---|---|---|---|
| S01_001 | happy | Create new workspace offline with full mission | App has zero workspaces and Ollama is stopped | Learner submits Create workspace with name "Rust CLI", Why "Ship a Rust CLI tool for log parsing at work", Success "Parse 1GB logs under 2s", Constraints "4 hrs/week", Out of scope "Async web servers" | Managed directory contains MISSION.md, NOTES.md, RESOURCES.md, REVIEW.md, lessons/, learning-records/, reference/; MISSION.md contains all four sections in MISSION-FORMAT.md order; workspace becomes active in Workspace hub |
| S01_002 | validation | Reject workspace creation with blank name or missing Why | Create workspace form is open | Learner submits with empty name and empty Why | Inline validation errors appear next to Name and Why; no directory is created on disk |
| S01_003 | boundary | Create workspace with 100-character name and special characters | App has zero workspaces | Learner submits name "AWS & Linux: Production Debugging / SRE Prep (2026) — Deep Dive Track 01234567890123456789012345" and valid Why | Slug is normalized to safe lowercase ASCII hyphenated directory name under 64 chars; display name preserves learner input; managed directory is initialized cleanly |
| S01_004 | duplicate | Create workspace with name matching an existing workspace | Managed workspace "Rust CLI" already exists | Learner submits Create workspace with name "Rust CLI" and valid Why | Beez creates a distinct managed slug (e.g. "rust-cli-2") or prompts for a unique name; original "Rust CLI" files and SQLite records remain unmodified |
| S01_005 | validation | Reject mission fields exceeding max length | Create workspace form is open | Learner submits a Why field of 50,000 characters | Inline validation error explains the character limit; no workspace directory is created |
| S01_006 | happy | Refine vague mission with AI when Ollama is reachable | Create workspace form has Why "Learn DevOps" and Ollama stub is online returning concrete follow-up questions | Learner activates "Refine mission with AI" | AI suggestion panel displays targeted challenge questions and a suggested concrete rewrite; learner can accept or keep original before saving |
| S01_007 | sad | Refine mission when AI is offline or times out | Create workspace form has valid fields and Ollama is stopped | Learner activates "Refine mission with AI" | Inline alert explains AI is offline and how to start Ollama; Save workspace remains enabled and saves the mission without AI |
| S01_008 | happy | Switch between two workspaces updates all surfaces | Managed workspaces "road-to-devops" (10 lessons) and "Rust CLI" (0 lessons) exist; "road-to-devops" is active | Learner selects "Rust CLI" in Workspace hub | Active workspace indicator switches to "Rust CLI"; Lesson library shows 0 lessons; Progress dashboard shows empty state for "Rust CLI" |
| S01_009 | sad | Switch to a workspace whose managed folder was deleted externally | Workspace "Rust CLI" is listed in SQLite but its directory was removed on disk | Learner selects "Rust CLI" in Workspace hub | Error panel states the managed workspace directory is missing and offers to remove the broken entry; app does not crash |
| S01_010 | empty | First launch with no workspaces | App data directory has no workspaces | Learner opens Beez | Workspace hub renders empty state with both "Create workspace" and "Import existing workspace" actions |
| S01_011 | happy | Import real road-to-devops workspace safely | Source folder is a read-only snapshot of road-to-devops (18 learning records, 10 lessons, 25 review rows across active/retired, 13 session log entries, reference/GLOSSARY.md, .kilo/node_modules/) | Learner selects road-to-devops in Import existing workspace | Managed copy contains only teach files (no .kilo or .DS_Store); import summary reports 10 lessons, 18 learning records, 10 active review items, 15 retired items, and 13 session log entries; source directory checksums and mtimes are unchanged |
| S01_012 | validation | Import ignores symlinks pointing outside source directory | Source folder contains MISSION.md and a symlink "lessons/escape.html" pointing to "/etc/hosts" | Learner imports the source folder | Symlink is skipped with a warning in the import summary; "/etc/hosts" is not copied into the managed workspace |
| S01_013 | sad | Import fails cleanly when disk copy is interrupted | Source folder is valid road-to-devops copy; managed target directory is simulated unwritable | Learner attempts to import the source folder | Actionable error panel explains the copy failed; no half-copied workspace directory or SQLite row remains; source directory is untouched |
| S01_014 | duplicate | Re-import an already imported workspace | road-to-devops was already imported as managed workspace "road-to-devops" | Learner imports the same road-to-devops source folder again | Beez creates a new managed copy with a suffixed slug (e.g. "road-to-devops-2"); original managed copy and source directory are untouched |
| S01_015 | boundary | Parse malformed REVIEW.md with extra separator columns, blank lines, and mixed done rows | Source folder has REVIEW.md with 8-column separator under 6-column header, blank lines inside Active items, and done rows in both Active and Retired tables | Learner imports the source folder | All 10 active and 15 retired items parse without throwing; duplicate item numbers across Active and Retired deduplicate by item number; zero rows are silently dropped |
| S01_016 | boundary | Import workspace with root GLOSSARY.md instead of reference/GLOSSARY.md | Source folder has MISSION.md and root GLOSSARY.md (no reference/ directory) | Learner imports the source folder | Root GLOSSARY.md is copied and indexed as the workspace glossary; Workspace files lists GLOSSARY.md cleanly |
| S01_017 | empty | Import minimal valid teach workspace with only MISSION.md | Source folder contains only MISSION.md and no lessons, records, or REVIEW.md | Learner imports the source folder | Import succeeds and initializes missing standard directories and empty REVIEW.md/NOTES.md/RESOURCES.md; summary reports 0 lessons, 0 records, 0 reviews, 0 sessions |
| S01_018 | permission | Import folder lacking OS read permission | Selected folder has chmod 000 | Learner selects the unreadable folder for import | Permission state displays actionable message explaining folder read permission is required; no workspace directory or SQLite row is created |
| S01_019 | validation | Import folder with no recognizable teach structure | Selected folder contains only random.txt and image.png | Learner selects the folder for import | Error state explains no recognizable teach files (such as MISSION.md, REVIEW.md, lessons/, or learning-records/) were found; no workspace is created |
| S01_020 | happy | Edit and save MISSION.md offline and re-index SQLite | Managed workspace "road-to-devops" is active and Ollama is stopped | Learner edits MISSION.md in Workspace files and activates Save | Updated content is written atomically to managed MISSION.md; SQLite workspace metadata reflects the updated title/mission; confirmation toast appears |
| S01_021 | sad | Edit and save REVIEW.md with malformed table syntax | Managed workspace "road-to-devops" is active | Learner saves REVIEW.md with a broken table row missing pipes | File saves to disk (user owns raw Markdown); re-indexer logs a parse warning banner naming the affected line without crashing or wiping valid rows |
| S01_022 | concurrent | Concurrent save of the same managed file from two tabs or rapid double-save | Managed workspace "road-to-devops" is active with NOTES.md open | Two save requests for NOTES.md arrive simultaneously with different content | Atomic write (temp file plus rename) prevents partial or interleaved bytes on disk; SQLite index matches the final file on disk |
| S01_023 | permission | Reject path traversal or symlink escape on file read or save | Managed workspace "road-to-devops" is active | Caller requests file read or save for "../other-workspace/MISSION.md" or a symlink targeting outside the workspace | Request is rejected with an access-denied error; no bytes outside the managed workspace are read or written |
| S01_024 | boundary | Reject saving a workspace Markdown file larger than 2 MB | Managed workspace "road-to-devops" is active | Learner attempts to save a 2.5 MB NOTES.md payload | Validation error explains the 2 MB file size limit; existing NOTES.md on disk is unchanged |

## Coverage

| Path | Cases | Not applicable because |
|---|---|---|
| happy | S01_001, S01_006, S01_008, S01_011, S01_020 | |
| sad | S01_007, S01_009, S01_013, S01_021 | |
| validation | S01_002, S01_005, S01_012, S01_019 | |
| boundary | S01_003, S01_015, S01_016, S01_024 | |
| permission | S01_018, S01_023 | |
| duplicate | S01_004, S01_014 | |
| empty | S01_010, S01_017 | |
| concurrent | S01_022 | |

## Manual checks

None.

## Gaps

None.

## TL;DR

- Criteria: 9 (9 with rules, 0 gaps) · Rules: 15 · Cases: 24 (24 automated, 0 manual)
- Gaps: None
