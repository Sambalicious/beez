import { useQuery } from '@tanstack/react-query';
import { getQuiz } from '../api/quiz-api';
import { quizKeys } from './quizKeys';

export function useQuiz(workspaceId: string | undefined, quizId: string | undefined) {
  return useQuery({
    queryKey: quizKeys.detail(workspaceId ?? '', quizId ?? ''),
    queryFn: ({ signal }) => getQuiz(workspaceId ?? '', quizId ?? '', signal),
    enabled: Boolean(workspaceId && quizId),
  });
}
