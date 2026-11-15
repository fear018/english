import {
  modelStoryResponseSchema,
  sessionDetailSchema,
  sessionSchema,
  type CreateSessionBody,
} from '@engt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useSession(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['sessions', sessionId],
    enabled: Boolean(sessionId),
    queryFn: ({ signal }) =>
      apiRequest(`/api/sessions/${sessionId ?? ''}`, { schema: sessionDetailSchema, signal }),
  });
}

export function useCreateSession() {
  return useMutation({
    mutationFn: (body: CreateSessionBody) =>
      apiRequest('/api/sessions', { schema: sessionSchema, method: 'POST', body }),
  });
}

/** Random card mode: a practice session on a random cue card from the unlocked units. */
export function useCreateRandomCardSession() {
  return useMutation({
    mutationFn: () =>
      apiRequest('/api/sessions/random-card', { schema: sessionSchema, method: 'POST' }),
  });
}

export function useEndSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest(`/api/sessions/${sessionId}/end`, { schema: sessionSchema, method: 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['units'] });
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
}

export function useModelStory(sessionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['model-story', sessionId],
    enabled: Boolean(sessionId) && enabled,
    queryFn: ({ signal }) =>
      apiRequest(`/api/sessions/${sessionId ?? ''}/model-story`, {
        schema: modelStoryResponseSchema,
        signal,
      }),
    refetchInterval: (query) => (query.state.data?.status === 'pending' ? 2500 : false),
  });
}
