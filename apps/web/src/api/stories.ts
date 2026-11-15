import {
  addWordsResponseSchema,
  sessionSchema,
  storyDetailSchema,
  storyListResponseSchema,
  translateResponseSchema,
  type AddStoryWordBody,
  type TranslateBody,
} from '@engt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export function useTranslate() {
  return useMutation({
    mutationFn: (body: TranslateBody) =>
      apiRequest('/api/translate', { schema: translateResponseSchema, method: 'POST', body }),
  });
}

export function useAddStoryWord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AddStoryWordBody) =>
      apiRequest('/api/review/story-word', {
        schema: addWordsResponseSchema,
        method: 'POST',
        body,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['review'] }),
  });
}

export function useRetellStory() {
  return useMutation({
    mutationFn: (storyId: string) =>
      apiRequest(`/api/stories/${storyId}/retell`, { schema: sessionSchema, method: 'POST' }),
  });
}
