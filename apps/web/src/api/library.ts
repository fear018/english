import {
  grammarDetailSchema,
  grammarListResponseSchema,
  STATIC_PATHS,
  verbListSchema,
  wordListResponseSchema,
  wordShardSchema,
  type WordDetail,
} from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { loadData } from './data';

export function useWords() {
  return useQuery({
    queryKey: ['words'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.words, wordListResponseSchema, signal),
  });
}

export function useWordDetail(word: string, enabled: boolean) {
  const key = word.toLowerCase();
  return useQuery({
    queryKey: ['word-shard', STATIC_PATHS.wordShard(key)],
    enabled,
    queryFn: ({ signal }) => loadData(STATIC_PATHS.wordShard(key), wordShardSchema, signal),
    select: (shard): WordDetail => ({ word: key, stories: shard[key] ?? [] }),
  });
}

export function useVerbs() {
  return useQuery({
    queryKey: ['verbs'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.verbs, verbListSchema, signal),
  });
}

export function useGrammar() {
  return useQuery({
    queryKey: ['grammar'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.grammar, grammarListResponseSchema, signal),
  });
}

export function useGrammarDetail(code: string, enabled: boolean) {
  return useQuery({
    queryKey: ['grammar', code],
    enabled,
    queryFn: ({ signal }) => loadData(STATIC_PATHS.grammarItem(code), grammarDetailSchema, signal),
  });
}
