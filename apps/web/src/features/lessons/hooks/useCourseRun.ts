import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getCourseRun } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';

export function useCourseRun(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  const id = workspaceId ?? '';
  const query = useQuery({
    queryKey: lessonsKeys.courseRun(id),
    queryFn: ({ signal }) => getCourseRun(id, signal),
    enabled: Boolean(workspaceId),
    refetchInterval: (current) => {
      const run = current.state.data?.run;
      return run?.status === 'running' ? 1000 : false;
    },
  });

  const completedLessons = query.data?.run?.completedLessons;
  const previous = useRef<{ workspaceId: string; completed: number } | null>(null);
  useEffect(() => {
    if (completedLessons === undefined || !workspaceId) return;
    const last = previous.current;
    previous.current = { workspaceId, completed: completedLessons };
    if (!last || last.workspaceId !== workspaceId) return;
    if (last.completed === completedLessons) return;
    void queryClient.invalidateQueries({ queryKey: lessonsKeys.list(workspaceId) });
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
    void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
  }, [completedLessons, queryClient, workspaceId]);

  return query;
}
