import {
  collocationGuideSchema,
  grammarGuideSchema,
  polishCourseSchema,
  STATIC_PATHS,
  type PolishLevel,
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

export function usePolish(level: PolishLevel) {
  return useQuery({
    queryKey: ['polish', level],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.polish(level), polishCourseSchema, signal),
  });
}
