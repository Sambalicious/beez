import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LessonQaRequest, LessonQaResponse, LessonQaThreadResponse } from '@beez/contracts';
import { askLessonQuestion } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

export function useLessonQa(workspaceId: string, lessonId: string) {
  const queryClient = useQueryClient();
  return useMutation<LessonQaResponse, Error, LessonQaRequest>({
    mutationFn: (body) => askLessonQuestion(workspaceId, lessonId, body),
    onSuccess: (response) => {
      queryClient.setQueryData<LessonQaThreadResponse>(lessonsKeys.qa(workspaceId, lessonId), (current) => {
        const existing = (current?.messages ?? []).filter(
          (message) =>
            message.id !== response.userMessage.id && message.id !== response.assistantMessage.id,
        );
        return {
          lessonId,
          messages: [...existing, response.userMessage, response.assistantMessage],
        };
      });
    },
  });
}
