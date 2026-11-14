import { healthResponseSchema } from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) =>
      apiRequest('/api/health', { schema: healthResponseSchema, acceptStatuses: [503], signal }),
    refetchInterval: 15_000,
    retry: false,
  });
}
