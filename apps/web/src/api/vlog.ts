import {
  recordingSchema,
  vlogDetailSchema,
  vlogListResponseSchema,
  vlogOutlineResponseSchema,
  type VlogOutline,
} from '@engt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from './client';

export function useOutline(prepSessionId: string | undefined) {
  return useQuery({
    queryKey: ['outline', prepSessionId],
    enabled: Boolean(prepSessionId),
    queryFn: ({ signal }) =>
      apiRequest(`/api/vlog/${prepSessionId ?? ''}/outline`, {
        schema: vlogOutlineResponseSchema,
        signal,
      }),
  });
}

export function useGenerateOutline(prepSessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/api/vlog/${prepSessionId}/outline`, {
        schema: vlogOutlineResponseSchema,
        method: 'POST',
      }),
    onSuccess: (data) => queryClient.setQueryData(['outline', prepSessionId], data),
  });
}

export function useSaveOutline(prepSessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (outline: VlogOutline) =>
      apiRequest(`/api/vlog/${prepSessionId}/outline`, {
        schema: vlogOutlineResponseSchema,
        method: 'PUT',
        body: outline,
      }),
    onSuccess: (data) => queryClient.setQueryData(['outline', prepSessionId], data),
  });
}

export function useVlogs() {
  return useQuery({
    queryKey: ['vlogs'],
    queryFn: ({ signal }) => apiRequest('/api/vlogs', { schema: vlogListResponseSchema, signal }),
  });
}

export function useVlog(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['vlogs', sessionId],
    enabled: Boolean(sessionId),
    queryFn: ({ signal }) =>
      apiRequest(`/api/vlogs/${sessionId ?? ''}`, { schema: vlogDetailSchema, signal }),
    refetchInterval: (query) =>
      query.state.data &&
      query.state.data.analysisStatus !== 'pending' &&
      query.state.data.analysisStatus !== null
        ? false
        : 4000,
  });
}

export function createRecording(sessionId: string, mime: string) {
  return apiRequest('/api/recordings', {
    schema: recordingSchema,
    method: 'POST',
    body: { sessionId, mime },
  });
}

export async function uploadChunk(recordingId: string, chunk: Blob): Promise<void> {
  const response = await fetch(`/api/recordings/${recordingId}/chunks`, {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: chunk,
  });
  if (!response.ok) throw new Error(`Chunk upload failed (${response.status})`);
}

export function completeRecording(recordingId: string, durationMs: number) {
  return apiRequest(`/api/recordings/${recordingId}/complete`, {
    schema: recordingSchema,
    method: 'POST',
    body: { durationMs },
  });
}
