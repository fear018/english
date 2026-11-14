import { unitDetailSchema, unitListResponseSchema } from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useUnits() {
  return useQuery({
    queryKey: ['units'],
    queryFn: ({ signal }) => apiRequest('/api/units', { schema: unitListResponseSchema, signal }),
  });
}

export function useUnit(unitId: string | undefined) {
  return useQuery({
    queryKey: ['units', unitId],
    enabled: Boolean(unitId),
    queryFn: ({ signal }) =>
      apiRequest(`/api/units/${unitId ?? ''}`, { schema: unitDetailSchema, signal }),
  });
}
