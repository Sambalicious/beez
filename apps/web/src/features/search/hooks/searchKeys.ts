export const searchKeys = {
  all: (workspaceId: string) => ['search', workspaceId] as const,
  query: (workspaceId: string, query: string) => [...searchKeys.all(workspaceId), query] as const,
};
