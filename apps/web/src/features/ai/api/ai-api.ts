import type { AiProviderId, AiStatusResponse, TestAiConnectionResponse } from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

export function getAiStatus(signal?: AbortSignal): Promise<AiStatusResponse> {
  return apiFetch<AiStatusResponse>('/ai/status', { signal });
}

export function selectAiProvider(provider: AiProviderId): Promise<AiStatusResponse> {
  return apiFetch<AiStatusResponse>('/ai/provider', { method: 'PATCH', body: { provider } });
}

export function testAiConnection(provider?: AiProviderId): Promise<TestAiConnectionResponse> {
  return apiFetch<TestAiConnectionResponse>('/ai/test', {
    method: 'POST',
    body: provider ? { provider } : {},
  });
}
