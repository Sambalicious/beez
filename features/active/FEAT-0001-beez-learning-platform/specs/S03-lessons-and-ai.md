# S03 — Lessons, sandboxed reader, AI Q&A, learning records, and session log

Feature: FEAT-0001-beez-learning-platform · Stories: S5, S6 · Owner role: Spec Writer

## Criteria

| AC | Criterion (quoted from PRD) | Rules |
|---|---|---|
| AC05_04 | "At quiz completion, Beez evaluates whether to write a new learning-records/NNNN-slug.md (scanning for highest existing NNNN + 1) strictly when one of the four /teach criteria is met—demonstrated understanding, disclosed prior knowledge, corrected misconception, or confirmed mission shift—and never for mere exposure; the user sees a confirmation summary of every file written or updated." | R03_01, R03_02 |
| AC05_05 | "Completing a session appends a new dated YYYY-MM-DD entry to the session log without overwriting or mutating prior session entries." | R03_03 |
| AC06_01 | "Lesson library & generator lists all lessons/NNNN-slug.html files in sequential order with title, number, and status, and shows an empty state with a 'Generate first lesson' CTA when no lessons exist." | R03_04, R03_05 |
| AC06_02 | "Clicking a lesson opens Lesson reader, rendering the self-contained HTML cleanly inside a sandboxed view; relative links to sibling lessons (./NNNN-*.html) and references (../reference/*.html, GLOSSARY.md) navigate in-app rather than breaking or leaving the app." | R03_06, R03_07 |
| AC06_03 | "Lesson reader provides a working Print / Export PDF action and an AI teacher follow-up Q&A drawer grounded in the active lesson, MISSION.md, and learning-records/." | R03_08, R03_09 |
| AC06_04 | "Generating a new lesson from Lesson library & generator accepts an optional topic focus (or auto-selects from MISSION.md + learning-records/ ZPD), streams/shows loading progress, saves the output as the next sequential lessons/NNNN-slug.html, and includes: clean Tufte-inspired printable CSS, links to related lessons/references when present, a primary source recommendation (preferring RESOURCES.md), and a follow-up-question reminder." | R03_10, R03_11 |
| AC06_05 | "If AI generation fails or no model is reachable, Lesson library & generator shows an actionable error state without creating a partial or broken .html file." | R03_12 |

## Rules

| ID | Rule | AC | Cases |
|---|---|---|---|
| R03_01 | Quiz completion writes a next-numbered learning record only when one of the four teach criteria is met and lists every written or updated file in the summary | AC05_04 | S03_001, S03_002, S03_003 |
| R03_02 | Mere exposure without evidence does not create a learning record | AC05_04 | S03_004 |
| R03_03 | Completing a session adds a new dated entry under Session log in notes without altering any prior session entry or unrelated notes prose | AC05_05 | S03_005, S03_006, S03_007 |
| R03_04 | Lesson library lists managed HTML lessons in ascending numeric order with title, number, and status | AC06_01 | S03_008, S03_009 |
| R03_05 | When a workspace has zero lessons, Lesson library displays an empty state with a Generate first lesson action | AC06_01 | S03_010 |
| R03_06 | Lesson reader renders lesson HTML strictly inside a sandboxed iframe without same-origin access so embedded scripts cannot touch the app origin | AC06_02 | S03_011, S03_012 |
| R03_07 | Relative links to sibling lessons and reference files inside Lesson reader navigate in-app while unsafe or escaping links are blocked | AC06_02 | S03_013, S03_014 |
| R03_08 | Lesson reader provides a Print or Export PDF action that prints the rendered lesson content cleanly | AC06_03 | S03_015, S03_M1 |
| R03_09 | Lesson reader AI follow-up Q&A grounds answers in the active lesson, mission, and learning records and degrades cleanly when AI is offline | AC06_03 | S03_016, S03_017 |
| R03_10 | Generating a lesson accepts an optional topic focus or infers the next topic from mission and learning records, saving atomically as the next sequential lesson file | AC06_04 | S03_018, S03_019, S03_020 |
| R03_11 | Generated lesson HTML includes printable Tufte-inspired CSS, links to related lessons or references when present, a primary source recommendation, and a follow-up reminder | AC06_04 | S03_018, S03_021 |
| R03_12 | When AI generation fails, times out, or AI is offline, Lesson library shows an actionable error and writes no partial HTML file | AC06_05 | S03_022, S03_023 |

## Cases

| ID | Path | Title | Setup | Action | Expected |
|---|---|---|---|---|---|
| S03_001 | happy | Quiz completion writes next sequential learning record when criterion is met | road-to-devops has highest learning record 0018-containers-fundamentals.md; learner completes quiz demonstrating understanding of Docker Compose networking; Ollama stub flags demonstrated_understanding | Learner completes the final quiz question | Beez creates learning-records/0019-docker-compose-networking.md; post-quiz summary lists "learning-records/0019-docker-compose-networking.md" and any updated REVIEW.md/NOTES.md files |
| S03_002 | boundary | Learning record numbering handles gaps in existing filenames | Workspace has 0001-intro.md and 0005-networking.md (0002-0004 absent) | Quiz completion qualifies for a new learning record | Beez scans highest existing number (0005) and writes 0006-<slug>.md without colliding or backfilling |
| S03_003 | sad | Learning record write failure surfaces warning without hiding quiz results | Quiz completion qualifies for LR-0019; learning-records/ is simulated unwritable | Beez attempts to persist post-quiz learning record | Post-quiz summary shows quiz score and an error alert naming the failed learning-record write; SQLite does not record a phantom LR-0019 |
| S03_004 | boundary | Mere exposure without demonstrated evidence creates zero learning records | Learner skips or misses all questions in a quiz (no demonstrated understanding, no corrected misconception, no disclosed prior knowledge, no mission shift) | Learner reaches quiz completion summary | Zero new files are created in learning-records/; summary explicitly states "No new learning record written" |
| S03_005 | happy | Session completion appends new dated entry under Session log in NOTES.md | road-to-devops NOTES.md has "## Session log (source for daily recall warm-up — newest first)" with 13 dated entries and Learner preferences above it; local date is 2026-12-15 | Learner completes Today's session | NOTES.md gains a "### 2026-12-15" entry under Session log; all 13 prior dated entries and all sections above Session log remain byte-for-byte unchanged |
| S03_006 | duplicate | Second completed session on the same calendar day appends bullets under existing today heading | NOTES.md already has a "### 2026-12-15" entry from an earlier review run today | Learner completes a lesson quiz later on 2026-12-15 | New activity bullets are appended under the existing "### 2026-12-15" heading without creating a duplicate heading or altering earlier dates |
| S03_007 | empty | Session log append creates Session log section if missing in NOTES.md | Managed workspace NOTES.md contains only "# Working Notes" with no Session log heading | Learner completes a session on 2026-12-15 | Beez appends "## Session log" and "### 2026-12-15" at the bottom of NOTES.md; existing "# Working Notes" text is preserved |
| S03_008 | happy | Lesson library lists road-to-devops lessons in sequential order | Managed road-to-devops workspace contains lessons 0001 through 0010 | Learner opens Lesson library | All 10 lessons appear in ascending order 0001 to 0010 with extracted HTML titles, 4-digit numbers, and status labels |
| S03_009 | boundary | Lesson library tolerates HTML file missing title tag | Workspace has lessons/0011-untitled-topic.html with no title element | Learner opens Lesson library | Lesson 0011 appears using a humanized slug fallback title ("Untitled topic") without crashing |
| S03_010 | empty | Lesson library empty state on new workspace | Workspace "Rust CLI" has 0 HTML files in lessons/ | Learner opens Lesson library | Empty state renders with "Generate first lesson" primary action |
| S03_011 | happy | Lesson reader displays self-contained HTML in sandboxed iframe | road-to-devops lesson 0010-docker-compose-fundamentals.html exists | Learner selects Lesson 0010 in Lesson library | Lesson reader opens with Lesson 0010 rendered inside a sandboxed iframe (no allow-same-origin) |
| S03_012 | permission | Untrusted script inside lesson HTML cannot access parent app origin or cookies | Lesson HTML contains an inline script attempting window.parent.document access and fetch to the local API | Learner opens that lesson in Lesson reader | Sandbox blocks parent DOM access and same-origin API requests; app UI and workspace state remain unaffected |
| S03_013 | happy | Relative links to sibling lesson and reference navigate in-app | Lesson 0010 contains links to "./0009-containers-and-docker-fundamentals.html" and "../reference/GLOSSARY.md" | Learner clicks the sibling lesson link | Lesson reader switches in-app to Lesson 0009 without opening an external browser or breaking the view |
| S03_014 | validation | Relative link attempting path traversal outside workspace is blocked | Lesson HTML contains a link to "../../../etc/passwd" or "javascript:alert(1)" | Learner clicks the malicious link | Navigation is blocked; inline warning explains the link target is not allowed |
| S03_015 | sad | Lesson reader handles missing lesson file cleanly | URL references lesson ID 0099 which does not exist in managed lessons/ | Learner opens Lesson 0099 | Error panel explains lesson 0099 was not found and offers a button back to Lesson library |
| S03_016 | happy | AI follow-up Q&A answers grounded in active lesson, mission, and records | Lesson 0010 is open in Lesson reader and Ollama stub is online | Learner submits "When should I use named volumes vs bind mounts?" in Q&A drawer | Drawer displays an AI response grounded in Lesson 0010, MISSION.md, and LR-0018 without modifying workspace files |
| S03_017 | sad | AI follow-up Q&A degrades cleanly when AI is offline | Lesson 0010 is open in Lesson reader and Ollama is stopped | Learner opens the Q&A drawer | Drawer shows offline explanation and disables Ask submission; lesson reading and Print remain fully usable |
| S03_018 | happy | Generate new lesson with explicit topic saves as next sequential HTML file | road-to-devops has lessons 0001-0010; Ollama stub returns valid lesson JSON/HTML for "GitHub Actions CI" | Learner enters topic "GitHub Actions CI" and activates Generate lesson | Loading progress shows while generating; lessons/0011-github-actions-ci.html is written atomically with Tufte CSS, related links, primary source from RESOURCES.md, and follow-up reminder; lesson opens in Lesson reader |
| S03_019 | happy | Generate new lesson without topic auto-selects from mission and ZPD | road-to-devops has MISSION.md and LR-0001..0018; Ollama stub selects next ZPD topic | Learner leaves topic blank and activates Generate lesson | AI prompt receives MISSION.md, learning records, and RESOURCES.md; generated lesson saves as next sequential file 0011-<slug>.html |
| S03_020 | concurrent | Concurrent lesson generation requests for the same workspace serialize numbering | road-to-devops has highest lesson 0010; two Generate lesson requests arrive at the same time | Both generation requests execute | Second request is either rejected as "Generation already in progress" or serialized to 0012; 0011 is never overwritten or corrupted |
| S03_021 | validation | Generated lesson missing required sections fails validation or is wrapped by template | Ollama stub returns bare body HTML without Tufte CSS or follow-up reminder | Beez builds the lesson document | Beez wraps validated structured lesson content in the canonical Tufte printable HTML template guaranteeing CSS, related links, primary source, and follow-up reminder |
| S03_022 | sad | AI generation failure leaves no partial HTML file on disk | road-to-devops has lessons 0001-0010; Ollama stub returns HTTP 500 mid-generation | Learner activates Generate lesson | Actionable error panel appears with Try again; lessons/ directory still contains only 0001-0010 with zero partial or .tmp files |
| S03_023 | sad | Generate lesson disabled with explanation when AI is offline | Ollama is stopped and no hosted API key is set | Learner opens Lesson library | Generate lesson action is disabled or shows an offline status explanation pointing to AI & app settings; existing lessons remain readable |

## Coverage

| Path | Cases | Not applicable because |
|---|---|---|
| happy | S03_001, S03_005, S03_008, S03_011, S03_013, S03_016, S03_018, S03_019 | |
| sad | S03_003, S03_015, S03_017, S03_022, S03_023 | |
| validation | S03_014, S03_021 | |
| boundary | S03_002, S03_004, S03_009 | |
| permission | S03_012 | |
| duplicate | S03_006 | |
| empty | S03_007, S03_010 | |
| concurrent | S03_020 | |

## Manual checks

| ID | Rule | How it is run | Required result |
|---|---|---|---|
| S03_M1 | R03_08 | Open Lesson 0010 in packaged Electron app, click Print / Export PDF, and inspect print preview or saved PDF | Clean printable Tufte layout with legible typography, no app sidebar chrome, and no clipped code blocks |

## Gaps

None.

## TL;DR

- Criteria: 7 (7 with rules, 0 gaps) · Rules: 12 · Cases: 24 (23 automated, 1 manual)
- Gaps: None
