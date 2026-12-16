import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DeleteLessonResponse } from '@beez/contracts';
import { deleteLesson } from '../api/lessons-api';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { todayKeys } from '../../today/hooks/todayKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';
import { lessonsKeys } from './lessonsKeys';

interface DeleteLessonVariables {
  workspaceId: string;
  lessonId: string;
}

export function useDeleteLesson(
  options?: Omit<UseMutationOptions<DeleteLessonResponse, Error, DeleteLessonVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, lessonId }) => deleteLesson(workspaceId, lessonId),
    onSuccess: (...params) => {
      const { workspaceId, lessonId } = params[1];
      // Drop cached copies of the deleted lesson once they are inactive; removing an active detail query would refetch it first.
      queryClient.removeQueries({
        queryKey: lessonsKeys.detail(workspaceId, lessonId),
        type: 'inactive',
      });
      void queryClient.invalidateQueries({ queryKey: lessonsKeys.list(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: lessonsKeys.courseRun(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: todayKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
