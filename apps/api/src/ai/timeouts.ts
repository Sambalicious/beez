// Local Ollama calls can spend tens of seconds loading a cold model and may run a second
// generation pass for JSON repair, so timeouts leave room for both instead of aborting midway.
export const AI_TIMEOUTS = {
  refineMission: 120_000,
  lessonPlan: 240_000,
  lessonSection: 180_000,
  lessonOutline: 120_000,
  lessonQa: 180_000,
  dailyRecallQuiz: 120_000,
  topicDrillQuiz: 240_000,
  lessonCheckQuiz: 240_000,
  gradeAnswer: 120_000,
  evaluateLearningRecord: 120_000,
} as const;
