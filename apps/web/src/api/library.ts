import {
  collocationGuideSchema,
  grammarGuideSchema,
  STATIC_PATHS,
  verbListSchema,
} from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { loadData } from './data';

export function useVerbs() {
  return useQuery({
    queryKey: ['verbs'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.verbs, verbListSchema, signal),
  });
}

export function useGrammar() {
  return useQuery({
    queryKey: ['grammar'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.grammar, grammarGuideSchema, signal),
  });
}

export function useCollocations() {
  return useQuery({
    queryKey: ['collocations'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.collocations, collocationGuideSchema, signal),
  });
}
