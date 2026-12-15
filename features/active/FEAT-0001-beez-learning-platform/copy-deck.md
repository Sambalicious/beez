### Voice and tone

Beez writes like a sharp, calm technical mentor sitting beside your desk.

1. **Direct.** State what happened and what to do next in plain English.
   - Do: "Ollama is not running. Start Ollama and try again."
   - Don't: "Oops! It looks like we're having a little trouble reaching your AI companion right now."
2. **Respectful.** Treat the learner as an experienced practitioner building durable skill, never as a student chasing points.
   - Do: "Daily recall runs on a later calendar day, never same-day."
   - Don't: "Great job studying today! Come back tomorrow to keep your awesome streak alive!"
3. **Specific.** Name exact files, dates, counts, and recovery steps instead of generic reassurances.
   - Do: "Saved learning-records/0019-docker-compose-networking.md and updated NOTES.md."
   - Don't: "Your progress has been seamlessly updated in the background."

**Tone shifts across contexts:**
- **Success:** Brief and grounded. Confirm the exact file, count, or new review date and stop.
- **Error:** Cause plus next action. Never blame the learner or hide what failed.
- **Empty:** One clear sentence on what belongs here plus one obvious action to start.
- **Destructive or consequential confirmation:** Plain statement of the trade-off (such as skipping spaced retrieval) without lecturing.

### Glossary

| Term | Use | Avoid | Notes |
|---|---|---|---|
| Workspace | Workspace | Vault, project, course, folder (except OS picker) | One `/teach` mission and its managed files |
| Daily recall | Daily recall | Warm-up quiz, yesterday's test | Stage 1: previous calendar day's logged material |
| Spaced review | Spaced review | Flashcards, deck, revision | Stage 2: due `REVIEW.md` correction items |
| Review item | Review item | Card, mistake, error item | One numbered row in `REVIEW.md` (`#24`) |
| Nailed | Nailed | Correct, passed, mastered | Clean retrieval grade advancing stage (`1d -> 3d -> 7d -> retired`) |
| Missed/Shaky | Missed/Shaky | Wrong, failed, bad | Grade that resets stage to `1d` and increments misses |
| Learning record | Learning record | Note, journal entry, ADR | Numbered `learning-records/NNNN-slug.md` file |
| Lesson | Lesson | Module, chapter, article | Self-contained `lessons/NNNN-slug.html` file |
| AI offline | AI offline | Disconnected, broken, AI error | Non-blocking state when no model is reachable |

### Copy deck

| Key (slot ID) | Screen/Component | State | Copy | Char limit | spec ID (if any) | Notes |
|---|---|---|---|---|---|---|
| `shell.nav.workspaces` | App shell | primary | Workspaces | 16 | S01_008 | Sidebar nav item |
| `shell.nav.today` | App shell | primary | Today's session | 20 | S02_001 | Sidebar nav item |
| `shell.nav.lessons` | App shell | primary | Lessons | 16 | S03_008 | Sidebar nav item |
| `shell.nav.progress` | App shell | primary | Progress | 16 | S04_001 | Sidebar nav item |
| `shell.nav.files` | App shell | primary | Workspace files | 20 | S01_020 | Sidebar nav item |
| `shell.nav.settings` | App shell | primary | Settings | 16 | S04_012 | Sidebar nav item |
| `shell.ai.ready` | App shell | primary | AI ready | 14 | S04_015 | Status pill when provider reachable |
| `shell.ai.offline` | App shell | error | AI offline | 14 | S04_017 | Status pill when no model reachable |
| `hub.header.title` | Workspace hub | primary | Workspaces | 20 | S01_001 | Page H1 |
| `hub.action.create` | Workspace hub | primary | Create workspace | 22 | S01_001 | Primary button |
| `hub.action.import` | Workspace hub | primary | Import existing workspace | 28 | S01_011 | Secondary button |
| `hub.empty.heading` | Workspace hub | empty | Start your first learning workspace | 40 | S01_010 | First-launch heading |
| `hub.empty.body` | Workspace hub | empty | Create a workspace with a clear mission, or copy-import an existing /teach folder without modifying the original. | 130 | S01_010 | First-launch body |
| `hub.create.title` | Create dialog | primary | Create workspace | 22 | S01_001 | Dialog header title |
| `hub.create.refine` | Create dialog | primary | Refine mission with AI | 26 | S01_006 | Optional AI challenge CTA |
| `hub.create.save` | Create dialog | primary | Save workspace | 18 | S01_001 | Primary dialog submit |
| `hub.toast.created` | Workspace hub | success | Workspace created and ready on disk. | 45 | S01_001 | Confirmation toast |
| `hub.import.success` | Workspace hub | success | Imported a safe copy: {lessons} lessons, {records} learning records, {active} active reviews ({due} due), {retired} retired, and {sessions} sessions. Source folder untouched. | 190 | S01_011 | Interpolated counts |
| `hub.import.permission` | Workspace hub | permission | Beez cannot read that folder. Grant read permission in macOS settings or choose another folder. | 110 | S01_018 | Permission alert panel |
| `hub.import.invalid` | Workspace hub | error | No recognizable /teach files found in that folder. Choose a folder containing MISSION.md, REVIEW.md, lessons, or learning records. | 145 | S01_019 | Error alert panel |
| `hub.switch.missing` | Workspace hub | error | The managed folder for {name} is missing on disk. Remove this entry or import the workspace again. | 115 | S01_009 | Missing folder alert |
| `today.header.title` | Today's session | primary | Today's session | 20 | S02_001 | Page H1 |
| `today.banner.offline` | Today's session | error | AI is offline. Start Ollama or check Settings to run quizzes. You can still view due reviews and open existing lessons. | 135 | S02_011 | Degraded-mode banner |
| `today.stage1.title` | Today's session | primary | 1. Daily recall | 20 | S02_001 | Stage 1 heading |
| `today.stage1.sameday` | Today's session | primary | Daily recall runs on a later calendar day, never same-day. | 65 | S02_005 | Exact same-day rule text |
| `today.stage1.empty` | Today's session | empty | No prior session to recall yet. | 36 | S02_002 | Brand-new workspace |
| `today.stage1.action` | Today's session | primary | Start daily recall | 22 | S02_001 | Stage 1 primary button |
| `today.stage2.title` | Today's session | primary | 2. Due spaced reviews | 26 | S02_001 | Stage 2 heading |
| `today.stage2.empty` | Today's session | empty | No reviews due today. | 26 | S02_002 | Zero due items |
| `today.stage2.action` | Today's session | primary | Start spaced review | 24 | S02_001 | Stage 2 primary button |
| `today.stage3.title` | Today's session | primary | 3. New material | 20 | S02_001 | Stage 3 heading |
| `today.stage3.locked` | Today's session | primary | Complete daily recall and due reviews before starting new material. | 74 | S02_009 | Locked Stage 3 helper |
| `today.stage3.skip` | Today's session | primary | Skip to new material | 24 | S02_010 | Subordinate link |
| `today.skip.title` | Skip dialog | primary | Skip recall and reviews? | 28 | S02_010 | Confirmation dialog title |
| `today.skip.body` | Skip dialog | primary | Skipping weakens long-term retention. Due review items will remain queued until you complete them. | 110 | S02_010 | Confirmation dialog body |
| `today.skip.confirm` | Skip dialog | primary | Skip for today | 18 | S02_010 | Confirm CTA |
| `today.banner.complete` | Today's session | success | Daily recall and due reviews are complete. You are ready for new material. | 80 | S02_003 | Settled success banner |
| `today.alert.error` | Today's session | error | Could not load Today's session. Try again to reload your workspace state. | 80 | S02_011 | Load error panel |
| `quiz.header.title` | Graded quiz | primary | {modeLabel} | 24 | S02_012 | Daily recall / Spaced review / Lesson check |
| `quiz.action.back` | Graded quiz | primary | Today's session | 20 | S02_012 | Back navigation link |
| `quiz.loading.grading` | Graded quiz | loading | Grading your answer... | 26 | S02_014 | Shown after 400ms |
| `quiz.input.label` | Graded quiz | primary | Your answer | 16 | S02_012 | Textarea label |
| `quiz.action.submit` | Graded quiz | primary | Submit answer | 18 | S02_014 | Primary button |
| `quiz.action.next` | Graded quiz | primary | Next question | 18 | S02_015 | Advances after grade |
| `quiz.verdict.nailed` | Graded quiz | success | Nailed. Next review: {nextStage} on {nextDate}. | 56 | S02_014 | Post-submit success |
| `quiz.verdict.missed` | Graded quiz | error | Missed/Shaky. Reset to 1d (due {nextDate}). | 54 | S02_015 | Post-submit miss |
| `quiz.error.empty` | Graded quiz | error | Enter an answer before submitting. | 40 | S02_023 | Inline validation error |
| `quiz.error.grade` | Graded quiz | error | Grading failed because the AI provider did not respond. Your answer is kept. Try again. | 96 | S02_016 | Grading error panel |
| `quiz.summary.heading` | Graded quiz | success | Quiz complete | 18 | S03_001 | Completion heading |
| `quiz.summary.files` | Graded quiz | success | Files updated on disk: {fileList}. | 120 | S03_001 | Lists exact workspace paths |
| `quiz.summary.no_lr` | Graded quiz | success | No new learning record written (no criterion met). | 56 | S03_004 | Mere-exposure rule |
| `lessons.header.title` | Lesson library | primary | Lessons | 16 | S03_008 | Page H1 |
| `lessons.generator.heading` | Lesson library | primary | Generate a new lesson | 26 | S03_018 | Generator card heading |
| `lessons.generator.label` | Lesson library | primary | Topic focus (optional) | 26 | S03_018 | Input label |
| `lessons.generator.action` | Lesson library | primary | Generate lesson | 20 | S03_018 | Primary button |
| `lessons.empty.heading` | Lesson library | empty | No lessons in this workspace yet | 36 | S03_010 | Empty heading |
| `lessons.empty.action` | Lesson library | empty | Generate first lesson | 24 | S03_010 | Empty state primary CTA |
| `lessons.toast.generated` | Lesson library | success | Saved lessons/{filename}. | 48 | S03_018 | Generation success toast |
| `lessons.error.generate` | Lesson library | error | Lesson generation failed. No partial file was written. Check your AI provider and try again. | 100 | S03_022 | Generation error panel |
| `lessons.offline.note` | Lesson library | error | AI is offline. Start Ollama or check Settings to generate lessons. Existing lessons remain readable. | 110 | S03_023 | Offline helper text |
| `reader.action.print` | Lesson reader | primary | Print / PDF | 16 | S03_015 | Toolbar secondary button |
| `reader.action.ask` | Lesson reader | primary | Ask teacher | 16 | S03_016 | Toolbar primary toggle |
| `reader.qa.title` | Lesson reader | primary | Ask teacher | 16 | S03_016 | Drawer header title |
| `reader.qa.offline` | Lesson reader | error | AI is offline. Start Ollama or check Settings to ask follow-up questions. You can keep reading and printing this lesson. | 128 | S03_017 | Drawer offline banner |
| `reader.alert.blocked` | Lesson reader | error | Link blocked. Only sibling lessons, workspace references, and HTTPS links can open here. | 96 | S03_014 | Blocked link inline alert |
| `reader.error.notfound` | Lesson reader | error | Lesson {lessonId} was not found in this workspace. Return to Lessons to pick another file. | 98 | S03_015 | Missing lesson panel |
| `dashboard.header.title` | Progress dashboard | primary | Progress | 16 | S04_001 | Page H1 |
| `dashboard.metric.streak` | Progress dashboard | primary | Study streak | 16 | S04_001 | Metric card label |
| `dashboard.metric.due` | Progress dashboard | primary | Due reviews | 16 | S04_001 | Metric card label |
| `dashboard.metric.recall` | Progress dashboard | primary | Daily recall | 16 | S04_001 | Metric card label |
| `dashboard.metric.retired` | Progress dashboard | primary | Retired items | 16 | S04_001 | Metric card label |
| `dashboard.mastery.heading` | Progress dashboard | primary | Mastery by topic | 20 | S04_005 | Section H2 |
| `dashboard.timeline.heading` | Progress dashboard | primary | Learning timeline | 20 | S04_006 | Section H2 |
| `dashboard.empty.heading` | Progress dashboard | empty | No learning activity recorded yet | 38 | S04_009 | Empty heading |
| `dashboard.empty.body` | Progress dashboard | empty | Start Today's session or generate your first lesson to track streaks, reviews, and topic mastery. | 105 | S04_009 | Empty body |
| `dashboard.error.load` | Progress dashboard | error | Could not load progress data. Try again to refresh your workspace metrics. | 80 | S04_008 | Load error panel |
| `files.header.title` | Workspace files | primary | Workspace files | 20 | S01_020 | Page H1 |
| `files.action.save` | Workspace files | primary | Save file | 14 | S01_020 | Primary button |
| `files.toast.saved` | Workspace files | success | Saved {filename} and updated index. | 48 | S01_020 | Save confirmation toast |
| `files.warning.parse` | Workspace files | error | File saved, but line {line} in REVIEW.md could not be parsed. Fix the table row and save again. | 105 | S01_021 | Non-blocking parse warning |
| `files.error.size` | Workspace files | error | File exceeds the 2 MB limit. Shorten the file before saving. | 66 | S01_024 | Inline size error |
| `files.empty.state` | Workspace files | empty | Select a file from the list to read or edit. | 50 | S01_020 | Editor empty prompt |
| `files.error.load` | Workspace files | error | Could not read or save that file. Check workspace permissions and try again. | 82 | S01_023 | File error panel |
| `settings.header.title` | AI & app settings | primary | AI & app settings | 22 | S04_012 | Page H1 |
| `settings.action.test` | AI & app settings | primary | Test connection | 18 | S04_015 | Primary button |
| `settings.test.success` | AI & app settings | success | Connected to {provider} ({model}) in {latencyMs} ms. | 64 | S04_015 | Connection success panel |
| `settings.test.error` | AI & app settings | error | Could not reach {provider}. {causeDetail} Fix the configuration and try again. | 120 | S04_016 | Connection failure panel |
| `settings.env.unconfigured` | AI & app settings | primary | Not configured. Set {envVar} in your environment and restart Beez. | 74 | S04_014 | Hosted key guidance (D5) |
| `form.field.error` | Shared form | error | {fieldName} is required. | 48 | S01_002 | Inline field validation |

### Launch copy

Not in scope.

### Accessibility text

- `aria.nav.menu`: "Open navigation menu"
- `aria.overlay.close`: "Close dialog"
- `aria.drawer.close`: "Close Ask teacher drawer"
- `aria.reader.print`: "Print or export lesson as PDF"
- `aria.files.reveal`: "Reveal workspace folder in Finder"
- `aria.dashboard.dueLink`: "Open Today's session to review {dueCount} due items"
- `aria.dashboard.recallLink`: "Open Today's session to run daily recall"

### Conflicts

None.

### TL;DR for downstream agents

All user-facing strings for Beez live in this copy deck (`copy-deck.md`) under the exact `screen.element.state` keys defined in `design-spec.md`. Frontend must reference these keys verbatim rather than inventing inline prose, and QA can assert exact messages against the spec case IDs cited in the table. Zero strings are pending a spec decision.
