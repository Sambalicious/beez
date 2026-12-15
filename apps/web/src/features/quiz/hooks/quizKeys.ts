export const quizKeys = {
  all: ['quiz'] as const,
  detail: (workspaceId: string, quizId: string) => [...quizKeys.all, workspaceId, quizId] as const,
};
