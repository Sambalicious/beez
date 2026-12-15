# Spaced Review Tracker

The learner asked: for every correction, follow up the NEXT DAY (and keep spacing) with a retrieval
question until they nail it. This implements spaced retrieval of corrected misconceptions.

## How to run it

- At the START of each session, check this tracker for any item whose `Next review` date is today or
  earlier. Ask those as quick retrieval questions (no hints, no peeking) BEFORE new material.
- Grade the answer:
  - **Nailed it** -> advance the interval (1d -> 3d -> 7d -> done). Update `Next review` and `Stage`.
  - **Missed/shaky** -> re-explain briefly, reset interval to 1 day, increment `Misses`.
- When an item reaches `done` (clean recall at the 7d mark), mark it done and stop asking.
- Add a NEW row whenever a correction is issued in any session.
- Spacing schedule: **+1 day -> +3 days -> +7 days -> retire.**

Date format: YYYY-MM-DD.

## Active items

| #   | Correction (what to ask) | Source LR | Stage | Next review | Misses |
| --- | --- | --- | --- | --- | --- | --- | --- |

| 1   | Use `t3.micro` for the Free Tier, then an ENA-enabled AMI, then the exact SSM parameter path. CUE-CORRECTION-24 internal detail. Ask: "Walk through the RunInstances error chain: Free Tier -> AMI -> SSM." | session-{{TEN_DAYS_AGO}} | 1d | {{DUE_1D}} | 2 |

| 2   | Open port 22 via a security group at launch. | session-{{TEN_DAYS_AGO}} | done | retired | 0 |
| 7   | `df -h` reports disk free space per filesystem, `free -h` reports memory, and `top` shows CPU. CUE-CORRECTION-07 internal detail. Ask: "top vs free vs df - what does each answer?" | LR-0002 | 3d | {{DUE_3D}} | 1 |
| 18  | Terraform state maps configuration blocks to real cloud resources so plan knows what already exists. CUE-CORRECTION-18 internal detail. Ask: "What is Terraform state and what problem does it solve?" | session-{{TEN_DAYS_AGO}} | 7d | {{DUE_7D}} | 0 |

## Retired items (nailed)

| #   | Correction | Retired on |
| --- | --- | --- |
| 2   | Open port 22 via a security group at launch. | {{TEN_DAYS_AGO}} |
