import { knowledgeResponseSchema } from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useKnowledge() {
  return useQuery({
    queryKey: ['knowledge'],
    queryFn: ({ signal }) =>
      apiRequest('/api/knowledge', { schema: knowledgeResponseSchema, signal }),
  });
}
