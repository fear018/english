import { sessionSchema, storyDetailSchema, storyListResponseSchema } from '@engt/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useStories() {
  return useQuery({
    queryKey: ['stories'],
    queryFn: ({ signal }) =>
      apiRequest('/api/stories', { schema: storyListResponseSchema, signal }),
  });
}

export function useStory(id: string | null | undefined) {
  return useQuery({
    queryKey: ['stories', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) =>
      apiRequest(`/api/stories/${id ?? ''}`, { schema: storyDetailSchema, signal }),
  });
}

export function useRetellStory() {
  return useMutation({
    mutationFn: (storyId: string) =>
      apiRequest(`/api/stories/${storyId}/retell`, { schema: sessionSchema, method: 'POST' }),
  });
}
