export const lessonsKeys = {
  all: (workspaceId: string) => ['lessons', workspaceId] as const,
  list: (workspaceId: string) => [...lessonsKeys.all(workspaceId), 'list'] as const,
  detail: (workspaceId: string, lessonId: string) => [...lessonsKeys.all(workspaceId), 'detail', lessonId] as const,
  qa: (workspaceId: string, lessonId: string) => [...lessonsKeys.all(workspaceId), 'qa', lessonId] as const,
  courseRun: (workspaceId: string) => [...lessonsKeys.all(workspaceId), 'course-run'] as const,
};
