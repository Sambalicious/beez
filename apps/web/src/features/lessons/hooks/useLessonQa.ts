import { useMutation } from '@tanstack/react-query';
import type { LessonQaResponse } from '@beez/contracts';
import { askLessonQuestion } from '../api/lessons-api';

export function useLessonQa(workspaceId: string, lessonId: string) {
  return useMutation<LessonQaResponse, Error, string>({
    mutationFn: (question) => askLessonQuestion(workspaceId, lessonId, { question }),
  });
}
