export const filesKeys = {
  all: (workspaceId: string) => ['files', workspaceId] as const,
  list: (workspaceId: string) => [...filesKeys.all(workspaceId), 'list'] as const,
  content: (workspaceId: string, path: string) => [...filesKeys.all(workspaceId), 'content', path] as const,
  reviews: (workspaceId: string) => [...filesKeys.all(workspaceId), 'reviews'] as const,
};
