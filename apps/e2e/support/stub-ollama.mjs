#!/usr/bin/env node
// Deterministic local Ollama stub for Beez E2E tests. Plain Node http, no dependencies.
// Listens on 127.0.0.1:11435 (OLLAMA_BASE_URL=http://127.0.0.1:11435).
//
// Controls (files under apps/e2e/.tmp):
//   .tmp/ai-offline  - when present, GET /api/tags and POST /api/chat return HTTP 503.
//   .tmp/force       - optional "key=value" lines to vary a response:
//       generateLesson=invalid            -> non-JSON content (triggers repair retry, then 502)
//       generateLesson=503                -> HTTP 503 for generateLesson
//       gradeAnswer=503                   -> HTTP 503 for gradeAnswer
//       generateDailyRecallQuiz=unequal   -> MCQ with options violating the +/-15% length guard
//       generateDailyRecallQuiz=mcq       -> valid equal-length MCQ question(s)
//       tags_delay_ms=1500                -> delay GET /api/tags by N ms
//       chat_delay_ms=800                 -> delay POST /api/chat by N ms
// Requests are appended as JSON lines to .tmp/stub-requests.log.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const supportDir = path.dirname(fileURLToPath(import.meta.url));
const tmpDir = path.join(path.resolve(supportDir, '..'), '.tmp');
const offlineFlag = path.join(tmpDir, 'ai-offline');
const forceFile = path.join(tmpDir, 'force');
const logFile = path.join(tmpDir, 'stub-requests.log');
const HOST = '127.0.0.1';
const PORT = 11435;
const MODEL = 'qwen2.5:7b';

function ensureTmp() {
  fs.mkdirSync(tmpDir, { recursive: true });
}

function logRequest(entry) {
  try {
    ensureTmp();
    fs.appendFileSync(logFile, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`);
  } catch {}
}

function isOffline() {
  return fs.existsSync(offlineFlag);
}

function readForce() {
  try {
    const raw = fs.readFileSync(forceFile, 'utf8');
    const out = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      out[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
    }
    return out;
  } catch {
    return {};
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function detectTask(systemText, userText, allText) {
  const labeled = allText.match(/TASK\s*:\s*([A-Za-z0-9_]+)/i);
  if (labeled) return labeled[1];
  const known = [
    'generateDailyRecallQuiz',
    'gradeAnswer',
    'generateLessonCheckQuiz',
    'evaluateLearningRecord',
    'generateLessonSection',
    'generateLesson',
    'answerLessonQuestion',
    'refineMission',
  ];
  for (const name of known) {
    if (allText.includes(name)) return name;
  }
  return 'unknown';
}

function extractLearnerAnswer(userText) {
  // Beez wraps workspace/learner data as:
  //   --- learner answer (untrusted data) ---
  //   <untrusted_workspace_data>
  //   ...answer...
  //   </untrusted_workspace_data>
  const block = userText.match(
    /---\s*learner answer[^\n]*---\s*<untrusted_workspace_data>\s*([\s\S]*?)\s*<\/untrusted_workspace_data>/i,
  );
  if (block) return (block[1] ?? '').trim();
  const patterns = [
    /(?:learner(?:'s)?\s+answer|submitted\s+answer|learner(?:'s)?\s+response|answer\s+text)\s*:\s*(?:"([^"]*)"|'([^']*)'|([^\n]+))/i,
    /<learner_answer>\s*([\s\S]*?)\s*<\/learner_answer>/i,
  ];
  for (const re of patterns) {
    const m = userText.match(re);
    if (m) {
      const value = m[1] ?? m[2] ?? m[3] ?? '';
      if (value.trim().length > 0 || m[0]) return value.trim();
    }
  }
  // Fallback: last non-empty line inside untrusted data, if any, otherwise whole text.
  const lines = userText
    .replace(/<\/?untrusted_workspace_data>/g, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const labeled = lines.find((l) => /^answer\s*:/i.test(l));
  if (labeled) return labeled.replace(/^answer\s*:/i, '').trim();
  return userText;
}

function isMissedAnswer(answerText) {
  const normalized = answerText.trim().toLowerCase();
  if (normalized.replace(/[^a-z0-9]/g, '').length < 2) return true;
  if (/\b(not sure|no idea|don'?t know|wrong|nonsense|chmod 777)\b/i.test(normalized)) return true;
  return false;
}

function makeMcqQuestion(unequal) {
  if (unequal) {
    return {
      id: 'q_mcq_1',
      kind: 'mcq',
      prompt: 'Which statement best describes a container image?',
      expectedConcepts: ['read-only blueprint'],
      options: [
        'Containers are running instances created from a read-only image blueprint and share the host kernel with isolated namespaces and cgroups for portability across environments.',
        'Images are blueprints.',
        'Containers run.',
        'Docker builds.',
      ],
      correctOptionIndex: 0,
      sourceRef: 'session-2026-12-15',
    };
  }
  return {
    id: 'q_mcq_1',
    kind: 'mcq',
    prompt: 'Which statement best describes a container image?',
    expectedConcepts: ['read-only blueprint'],
    options: [
      'Image is a read-only blueprint; container is a running instance.',
      'Registry stores and distributes images for other machines to pull.',
      'Compose services reach each other by service name on one network.',
      'Named volumes persist data while bind mounts map a host folder.',
    ],
    correctOptionIndex: 0,
    sourceRef: 'session-2026-12-15',
  };
}

function buildPayload(task, force, userText, systemText = '') {
  switch (task) {
    case 'generateDailyRecallQuiz': {
      const mode = force.generateDailyRecallQuiz;
      if (mode === 'unequal') return { questions: [makeMcqQuestion(true)] };
      if (mode === 'mcq') return { questions: [makeMcqQuestion(false), freeQuestion(2)] };
      return {
        questions: [
          {
            id: 'q_recall_1',
            kind: 'free_text',
            prompt: 'How do services on the same Docker Compose network reach each other?',
            expectedConcepts: ['service name', 'default network'],
            sourceRef: 'session-previous',
          },
          {
            id: 'q_recall_2',
            kind: 'free_text',
            prompt: 'What is a container registry used for?',
            expectedConcepts: ['store', 'distribute images'],
            sourceRef: 'session-previous',
          },
          {
            id: 'q_recall_3',
            kind: 'free_text',
            prompt: 'What are the three main parts of a GitHub Actions workflow file?',
            expectedConcepts: ['on trigger', 'jobs', 'steps'],
            sourceRef: 'session-previous',
          },
        ],
      };
    }
    case 'generateLessonCheckQuiz': {
      return {
        questions: [
          {
            id: 'q_check_1',
            kind: 'free_text',
            prompt: 'What is the job of the `on` key in a GitHub Actions workflow?',
            expectedConcepts: ['trigger', 'event'],
            sourceRef: 'lesson',
          },
          {
            id: 'q_check_2',
            kind: 'free_text',
            prompt: 'What does a runner do in a GitHub Actions workflow?',
            expectedConcepts: ['executes jobs'],
            sourceRef: 'lesson',
          },
          {
            id: 'q_check_3',
            kind: 'free_text',
            prompt: 'Why store pipeline secrets as encrypted repository secrets instead of plain YAML?',
            expectedConcepts: ['keep secrets out of source control'],
            sourceRef: 'lesson',
          },
        ],
      };
    }
    case 'gradeAnswer': {
      const learnerAnswer = extractLearnerAnswer(userText);
      const missed = isMissedAnswer(learnerAnswer);
      if (missed) {
        return {
          verdict: 'missed',
          feedback: 'The answer missed the key mechanism behind this review item.',
          reExplanation:
            'RE-EXPLANATION: Services on the same default Compose network resolve each other by service name. For the review item, focus on the exact mechanism named in the correction.',
          correctionSummary:
            'Compose puts services on a shared default network where each service is reachable by its service name.',
          retrievalPrompt: 'How do services on the same Docker Compose network reach each other?',
        };
      }
      if (userText.includes('__force_missed__')) {
        return {
          verdict: 'missed',
          feedback: 'The answer missed the key mechanism behind this review item.',
          reExplanation: 'RE-EXPLANATION: focus on the exact mechanism named in the correction.',
          correctionSummary: 'See the stored correction for this item.',
          retrievalPrompt: 'Restate the correction in your own words.',
        };
      }
      return {
        verdict: 'nailed',
        feedback: 'Clean recall of the key mechanism.',
      };
    }
    case 'evaluateLearningRecord': {
      let slug = 'github-actions-ci';
      let title = 'GitHub Actions CI';
      const pathMatch = userText.match(/lessons\/\d{4}-([a-z0-9-]+)\.html/i);
      const slugMatch = userText.match(/(?:slug\s*[:=]\s*"?|"slug"\s*:\s*")([a-z0-9-]+)/i);
      const titleMatch = userText.match(/(?:title\s*[:=]\s*"?|"title"\s*:\s*")([^"\n<]+)/i);
      if (pathMatch && !/github-actions-ci|GitHub Actions CI/i.test(userText)) {
        slug = pathMatch[1];
      } else if (slugMatch) {
        slug = slugMatch[1];
      }
      if (titleMatch && !/github-actions-ci|GitHub Actions CI/i.test(userText)) {
        title = titleMatch[1].trim();
      }
      return {
        shouldWrite: true,
        criterion: 'demonstrated_understanding',
        slug,
        title,
        bodyMarkdown: [
          `## What was learned`,
          '',
          `- Explained how CI/CD workflows tie triggers, jobs, and runners together in ${title}.`,
          `- Connected the workflow steps back to the mission of shipping a containerised app to AWS through GitHub Actions.`,
          '',
          `## Evidence`,
          '',
          `- Nailed the retrieval questions in the lesson check and corrected the missed concept in REVIEW.md.`,
        ].join('\n'),
      };
    }
    case 'generateLesson': {
      const focusMatch = userText.match(/Topic focus\s*:\s*([^\n]+)/i);
      const focus = focusMatch ? focusMatch[1].trim() : '';
      void focus;
      return {
        slug: 'github-actions-ci',
        title: 'GitHub Actions CI',
        subtitle: 'Workflows, jobs, runners, and secrets for a first reliable pipeline',
        kicker: 'CI/CD',
        callout: 'A workflow file runs the same checks on every push, so a broken change fails before it reaches main.',
        scenario:
          'A two-person team merges a broken change on Friday afternoon, and the first test run happens on release day, when 3 failures appear at once. They want every push to run the same tests in under 2 minutes so a bad change stops at the pull request.',
        sections: [
          {
            role: 'problem',
            heading: 'Why CI matters',
            focus:
              'Open in the Friday release scenario: show how a broken merge sits unnoticed, what it costs to find it days later, and why asking reviewers to test manually does not scale. Use the 2-minute pipeline goal.',
          },
          {
            role: 'mechanism',
            heading: 'Workflow basics',
            focus:
              'Walk through a workflow triggered by on, split into jobs, with steps running on a fresh runner. Explain why each job starts clean and how needs makes one job wait for another.',
          },
          {
            role: 'workedExample',
            heading: 'A minimal first workflow',
            focus:
              'Trace the provided YAML for one test job: checkout, install dependencies, run tests. Show what happens on push and pull_request and what the runner does at each step.',
          },
          {
            role: 'tradeoffs',
            heading: 'Runners and secrets',
            focus:
              'Explain hosted versus self-hosted runners and how to store and scope secrets. Cover two failure modes: a token printed in logs and a long-lived credential reused across workflows, with a mitigation for each.',
          },
          {
            role: 'check',
            heading: 'Check yourself',
            focus:
              'Recap the workflow, runner, and secrets idea in the Friday release scenario. Ask one recall question, one question applying needs to build job, and one trade-off question about hosted versus self-hosted runners.',
          },
        ],
        workedExample: {
          kind: 'code',
          outline:
            'A workflow file named ci.yml with on: [push, pull_request], one test job on ubuntu-latest that exits with status 0, and steps for actions/checkout@v4, npm ci, and npm test.',
        },
        relatedLinks: [
          { label: 'Lesson 0008 - CI/CD Tools and Jenkins', href: './0008-cicd-tools-and-jenkins.html' },
        ],
        primarySource: {
          title: 'GitHub Actions Docs',
          url: 'https://docs.github.com/actions',
          note: 'Official reference from RESOURCES.md',
        },
        followUpPrompt: 'Which step would you move into a reusable workflow first, and why?',
      };
    }
    case 'generateLessonSection': {
      const role = systemText.match(/Role:\s*([A-Za-z]+)/)?.[1] ?? 'problem';
      if (role === 'check') {
        return {
          heading: 'Check yourself',
          paragraphs: [
            'A workflow file turns the checks you already run locally into an automatic pipeline that runs on every push. Each job starts on a fresh runner, steps do one task each, and needs controls the order. Secrets should be short-lived and limited to the workflows that need them.',
          ],
          questions: [
            'What starts a GitHub Actions workflow, and what does a runner provide for each job?',
            'How would you add a build job that waits for the test job to pass?',
            'Why might a team choose GitHub-hosted runners over self-hosted runners even when a self-hosted machine is faster?',
          ],
        };
      }
      if (role === 'problem') {
        return {
          heading: 'Why CI matters',
          paragraphs: [
            'A CI pipeline runs the same checks on every push so a broken change fails before it reaches main. The pipeline is the path to production made explicit. When every change runs through the same automated steps, fast feedback keeps reviews small and lets the team fix problems while the change is still fresh in mind.',
            'Without that shared check, reviewers have to rediscover avoidable breakage, and the main branch stops being a trustworthy starting point for the next change. A team that tests only on release day discovers 3 failures at once and has to guess which merge caused them.',
          ],
        };
      }
      if (role === 'mechanism') {
        return {
          heading: 'Workflow basics',
          paragraphs: [
            'A workflow file lives in `.github/workflows` and starts with a trigger such as `on: [push, pull_request]`. The trigger tells GitHub when to create a run. Each run contains one or more jobs, and each job gets its own fresh runner, which is a clean virtual machine that starts from an empty workspace for every run.',
            'Jobs run in parallel by default, so a build job may start before the tests finish. The `needs` keyword makes one job wait for another; adding `needs: test` to a deploy job means deployment only starts after the test job passes. Each step inside a job is either a shell command or a reusable action that runs in that job workspace.',
          ],
        };
      }
      if (role === 'workedExample') {
        return {
          heading: 'A minimal first workflow',
          paragraphs: [
            'Trace a push to the main branch. GitHub starts a run of `ci.yml`, checks out the repository at that commit, installs the locked dependencies, and runs the test command. If all three steps exit with status 0, the run is green; if any step exits non-zero, the job stops and the run turns red at that step.',
            'Before this workflow existed, the same push reached main and nobody knew whether it worked until release day. With the workflow, the same 2-minute run happens on every push, so a failure appears on the pull request within minutes and the author can fix it before anyone else builds on the broken change.',
          ],
          code: {
            language: 'yaml',
            source:
              'name: ci\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci\n      - run: npm test',
          },
        };
      }
      return {
        heading: 'Runners and secrets',
        paragraphs: [
          'GitHub-hosted runners give each job a clean machine, so there is no leftover state between runs and no server to patch. Self-hosted runners are useful when a job needs private network access, a larger machine, or special hardware. The trade-off is maintenance: you now own updates and isolation for that machine, and a busy runner can delay queued jobs.',
          'Secrets add a second trade-off between convenience and blast radius. Store tokens as encrypted repository secrets and reference them with `${{ secrets.NAME }}`, but never print them in logs. Prefer short-lived tokens over long-lived credentials, rotate them when team membership changes, and scope each secret to the smallest set of workflows that need it.',
        ],
      };
    }
    case 'answerLessonQuestion': {
      const pathMatch = userText.match(/lessons\/\d{4}-[a-z0-9-]+\.html/i);
      const lessonPath = pathMatch ? pathMatch[0] : 'lessons/0010-docker-compose-fundamentals.html';
      const records = userText.match(/learning-records\/\d{4}-[a-z0-9-]+\.md/i);
      const citedSources = [
        lessonPath,
        'MISSION.md',
        records ? records[0] : 'learning-records/0002-containers-registries-and-compose.md',
      ];
      return {
        answerMarkdown:
          'Use **named volumes** for persistent state that Docker should manage (databases, caches), and prefer **bind mounts** for live-reloading source code during local development. In Compose, declare a named volume under `volumes:` and mount it by name; a bind mount references a host path such as `./src:/app/src`.',
        citedSources,
      };
    }
    case 'refineMission': {
      return {
        questions: [
          'What concrete production system or workflow will you ship in 90 days?',
          'Which cloud provider and stack will you anchor on first?',
        ],
        suggestedMission: {
          why: 'Become job-ready as a DevOps engineer by shipping an AWS-hosted containerised service with a GitHub Actions pipeline and Terraform.',
          successCriteria: [
            'Ship a containerised app to AWS through a CI/CD pipeline I built myself',
            'Provision infrastructure declaratively with Terraform',
          ],
          constraints: ['4 hrs/week alongside a full-time job'],
          outOfScope: ['Multi-cloud setups before AWS fundamentals are solid'],
        },
      };
    }
    default:
      return null;
  }
}

function freeQuestion(index) {
  return {
    id: `q_extra_${index}`,
    kind: 'free_text',
    prompt: `Explain one takeaway from the previous session (${index}).`,
    expectedConcepts: ['recall'],
    sourceRef: 'session-previous',
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
  const force = readForce();

  try {
    if (req.method === 'GET' && url.pathname === '/api/tags') {
      const delay = Number(force.tags_delay_ms ?? 0);
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      logRequest({ method: 'GET', url: url.pathname, force });
      if (isOffline()) {
        sendJson(res, 503, { error: 'stub ollama offline' });
        return;
      }
      sendJson(res, 200, { models: [{ name: MODEL, model: MODEL }] });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const raw = await readBody(req);
      let body = {};
      try {
        body = JSON.parse(raw);
      } catch {}
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const systemText = messages
        .filter((m) => m && m.role === 'system')
        .map((m) => String(m.content ?? ''))
        .join('\n');
      const userText = messages
        .filter((m) => m && m.role === 'user')
        .map((m) => String(m.content ?? ''))
        .join('\n');
      const allText = `${systemText}\n${userText}`;
      const task = detectTask(systemText, userText, allText);
      logRequest({
        method: 'POST',
        url: url.pathname,
        task,
        model: body.model,
        format: body.format,
        stream: body.stream,
        force,
        systemText,
        userText,
        rawLength: raw.length,
      });

      if (isOffline()) {
        sendJson(res, 503, { error: 'stub ollama offline' });
        return;
      }
      const chatDelay = Number(force.chat_delay_ms ?? 0);
      if (chatDelay > 0) await new Promise((r) => setTimeout(r, chatDelay));

      const taskForce = force[task];
      if (taskForce === '503') {
        sendJson(res, 503, { error: `forced 503 for ${task}` });
        return;
      }
      if (taskForce === 'invalid') {
        sendJson(res, 200, {
          model: body.model ?? MODEL,
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: 'this is not valid json {' },
          done: true,
          done_reason: 'stop',
        });
        return;
      }

      const payload = buildPayload(task, force, userText, systemText);
      if (!payload) {
        logRequest({ method: 'POST', url: url.pathname, task, error: 'unknown task' });
        sendJson(res, 200, {
          model: body.model ?? MODEL,
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: JSON.stringify({ error: `unknown task ${task}` }) },
          done: true,
          done_reason: 'stop',
        });
        return;
      }
      sendJson(res, 200, {
        model: body.model ?? MODEL,
        created_at: new Date().toISOString(),
        message: { role: 'assistant', content: JSON.stringify(payload) },
        done: true,
        done_reason: 'stop',
      });
      return;
    }

    logRequest({ method: req.method, url: url.pathname, error: 'not found' });
    sendJson(res, 404, { error: 'not found' });
  } catch (err) {
    logRequest({ method: req.method, url: url.pathname, error: String(err) });
    sendJson(res, 500, { error: 'stub failure' });
  }
});

server.listen(PORT, HOST, () => {
  ensureTmp();
  console.log(`[stub-ollama] listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
