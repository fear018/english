import {
  grammarDetailSchema,
  grammarListResponseSchema,
  wordDetailSchema,
  wordListResponseSchema,
} from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useWords() {
  return useQuery({
    queryKey: ['words'],
    queryFn: ({ signal }) => apiRequest('/api/words', { schema: wordListResponseSchema, signal }),
  });
}

export function useWordDetail(word: string, enabled: boolean) {
  return useQuery({
    queryKey: ['words', word],
    enabled,
    queryFn: ({ signal }) =>
      apiRequest(`/api/words/${encodeURIComponent(word)}`, { schema: wordDetailSchema, signal }),
  });
}

export function useGrammar() {
  return useQuery({
    queryKey: ['grammar'],
    queryFn: ({ signal }) =>
      apiRequest('/api/grammar', { schema: grammarListResponseSchema, signal }),
  });
}

export function useGrammarDetail(code: string, enabled: boolean) {
  return useQuery({
    queryKey: ['grammar', code],
    enabled,
    queryFn: ({ signal }) =>
      apiRequest(`/api/grammar/${encodeURIComponent(code)}`, {
        schema: grammarDetailSchema,
        signal,
      }),
  });
}
