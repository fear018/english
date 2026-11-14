import {
  addWordsResponseSchema,
  reviewDueResponseSchema,
  reviewItemSchema,
  sessionReportSchema,
  spokenCheckResponseSchema,
  type ReviewGrade,
} from '@engt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from './client';

export function useReviewDue() {
  return useQuery({
    queryKey: ['review', 'due'],
    queryFn: ({ signal }) =>
      apiRequest('/api/review/due', { schema: reviewDueResponseSchema, signal }),
  });
}

export function useGradeReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, grade }: { id: string; grade: ReviewGrade }) =>
      apiRequest(`/api/review/${id}/grade`, {
        schema: reviewItemSchema,
        method: 'POST',
        body: { grade },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['review'] }),
  });
}

export function useAddWords() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { sessionId: string; words: string[] }) =>
      apiRequest('/api/review/words', { schema: addWordsResponseSchema, method: 'POST', body }),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['report', variables.sessionId] });
      await queryClient.invalidateQueries({ queryKey: ['review'] });
    },
  });
}

/** Sends a recorded spoken answer (raw audio body) for a correction card (T-42). */
export async function checkSpokenAnswer(id: string, audio: Blob) {
  const response = await fetch(`/api/review/${id}/spoken`, {
    method: 'POST',
    headers: { 'content-type': audio.type.split(';')[0] || 'audio/webm' },
    body: audio,
  });
  const json: unknown = await response.json();
  if (!response.ok)
    throw new ApiError(response.status, 'BAD_REQUEST', 'Could not check the answer');
  return spokenCheckResponseSchema.parse(json);
}

export function useSessionReport(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['report', sessionId],
    enabled: Boolean(sessionId),
    queryFn: ({ signal }) =>
      apiRequest(`/api/sessions/${sessionId ?? ''}/report`, {
        schema: sessionReportSchema,
        signal,
      }),
    // Poll while the post-session analysis is running.
    refetchInterval: (query) => {
      const status = query.state.data?.analysis?.status;
      return !query.state.data || !status || status === 'pending' ? 3000 : false;
    },
  });
}
