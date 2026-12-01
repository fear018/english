import { storyDetailSchema, storyListResponseSchema, type StoryReadBody } from '@engt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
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

/** Marks a story as read or unread; the list and the story refresh. */
export function useMarkRead(storyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StoryReadBody) =>
      apiRequest(`/api/stories/${storyId}/read`, { schema: z.undefined(), method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stories'] }),
  });
}
