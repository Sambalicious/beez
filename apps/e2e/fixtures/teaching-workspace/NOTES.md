# Working Notes

## Learner preferences

- Learning style: hands-on labs + retrieval quizzes + mental models + one curated deep-read per topic.
- Spaced review: for every correction, follow up the next day and keep spacing (+1d -> +3d -> +7d)
  until nailed. Tracked in `REVIEW.md`.
- Daily recall: at the start of each new-day session, recall the previous day's logged learning.
- Timing rule: only recall material on a LATER calendar day than it was learned, never same-day.

## Session log (source for daily recall warm-up - newest first)

Each entry lists what was covered, so the next session can ask recall questions on it.

### {{SESSION_DATE}}
- Docker Compose networking: services on the same default network resolve each other by service name; `ports` publishes to the host while `expose` stays internal.
- Container registries: images are built locally, pushed with `docker push`, and pulled by other machines with `docker pull`.
- GitHub Actions basics: a workflow is a YAML file in `.github/workflows/` with a trigger (`on`), jobs, and steps that run on a runner.
- REVIEW: #24 (RunInstances error chain) missed again and reset to 1d; #7 (top/free/df) nailed and advanced to 3d.

### {{TEN_DAYS_AGO}}
- Linux permissions: chmod axes are r/w/x (4/2/1) over owner/group/others. An SSH private key must be 600.
- EC2 lifecycle: stop keeps the disk and is restartable; terminate is permanent.
