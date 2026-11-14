import { progressResponseSchema, todayResponseSchema } from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useProgress() {
  return useQuery({
    queryKey: ['progress'],
    queryFn: ({ signal }) =>
      apiRequest('/api/progress', { schema: progressResponseSchema, signal }),
  });
}

export function useToday() {
  return useQuery({
    queryKey: ['today'],
    queryFn: ({ signal }) => apiRequest('/api/today', { schema: todayResponseSchema, signal }),
  });
}
