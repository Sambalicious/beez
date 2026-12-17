import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LessonQaNotesResponse } from '@beez/contracts';
import { appendQaAnswerToNotes } from '../api/lessons-api';
import { filesKeys } from '../../files/hooks/filesKeys';
import { searchKeys } from '../../search/hooks/searchKeys';

export function useAppendQaAnswerToNotes(workspaceId: string, lessonId: string) {
  const queryClient = useQueryClient();
  return useMutation<LessonQaNotesResponse, Error, string>({
    mutationFn: (messageId) => appendQaAnswerToNotes(workspaceId, lessonId, messageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: filesKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: searchKeys.all(workspaceId) });
    },
  });
}
