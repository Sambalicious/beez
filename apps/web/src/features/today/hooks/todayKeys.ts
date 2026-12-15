export const todayKeys = {
  all: (workspaceId: string) => ['today', workspaceId] as const,
  detail: (workspaceId: string) => [...todayKeys.all(workspaceId), 'session'] as const,
};
