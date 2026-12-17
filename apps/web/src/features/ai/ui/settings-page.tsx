import { useState } from 'react';
import type { AiProviderConfigSummary, AiProviderId, AiStatusResponse } from '@beez/contracts';
import { CheckCircle2, ChevronRight, CircleDot, Cpu, Info, TriangleAlert, XCircle } from 'lucide-react';
import { cn } from 'cn';
import { copy, LABEL, fill } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/errors';
import { getDesktopBridge } from '../../../shared/desktop/bridge';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel, PageHeading, SectionHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useToast } from '../../../shared/ui/toast';
import { useAiStatus } from '../hooks/useAiStatus';
import { useSelectAiProvider } from '../hooks/useSelectAiProvider';
import { useTestAiConnection } from '../hooks/useTestAiConnection';

type TestOutcome =
  | { kind: 'success'; provider: string; model: string; latencyMs: number }
  | { kind: 'error'; message: string }
  | null;

const APP_VERSION = '0.1.0';

export function SettingsPage() {
  const aiQuery = useAiStatus();

  return renderQueryState(aiQuery, {
    LoadingStateView: (
      <div className="mx-auto w-full max-w-[740px]">
        <PageHeading>{copy('settings.header.title')}</PageHeading>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-32" />
          <div className="card p-5">
            <Skeleton className="mb-3 h-5 w-1/2" />
            <Skeleton className="mb-2 h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="card p-5">
            <Skeleton className="mb-3 h-5 w-1/2" />
            <Skeleton className="mb-2 h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      </div>
    ),
    ErrorStateView: (error) => (
      <div className="mx-auto w-full max-w-[740px]">
        <PageHeading>{copy('settings.header.title')}</PageHeading>
        <ErrorPanel
          message={errorMessage(error, 'Could not load AI settings. Try again.')}
          onRetry={() => {
            void aiQuery.refetch();
          }}
        />
      </div>
    ),
    SuccessStateView: ({ data }) => <SettingsContent status={data} />,
  });
}

function SettingsContent({ status }: { status: AiStatusResponse }) {
  const selectMutation = useSelectAiProvider();
  const testMutation = useTestAiConnection();
  const { pushToast } = useToast();

  const [testOutcome, setTestOutcome] = useState<TestOutcome>(null);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<AiProviderId | null>(null);

  const bridge = getDesktopBridge();
  const activeProvider = status.providers.find((provider) => provider.id === status.provider);

  const runTest = () => {
    setTestOutcome(null);
    testMutation.mutate(status.provider, {
      onSuccess: (response) => {
        if (response.reachable && response.modelAvailable) {
          setTestOutcome({
            kind: 'success',
            provider: response.provider,
            model: response.model,
            latencyMs: response.latencyMs,
          });
          return;
        }
        setTestOutcome({ kind: 'error', message: response.detail });
      },
      onError: (error) => {
        if (isApiError(error, 'AI_UNAVAILABLE') || isApiError(error, 'PROVIDER_NOT_CONFIGURED')) {
          setTestOutcome({ kind: 'error', message: error.message });
          return;
        }
        setTestOutcome({ kind: 'error', message: errorMessage(error, 'Connection test failed. Try again.') });
      },
    });
  };

  const activateProvider = (provider: AiProviderConfigSummary) => {
    setProviderError(null);
    setSwitchingId(provider.id);
    selectMutation.mutate(provider.id, {
      onSuccess: () => {
        setSwitchingId(null);
        setTestOutcome(null);
        pushToast({ message: `Active provider set to ${provider.label}.`, tone: 'success' });
      },
      onError: (error) => {
        setSwitchingId(null);
        setProviderError(
          isApiError(error, 'PROVIDER_NOT_CONFIGURED')
            ? error.message
            : errorMessage(error, 'Could not switch the provider. Try again.'),
        );
      },
    });
  };

  return (
    <div className="mx-auto w-full max-w-[740px]">
      <PageHeading>{copy('settings.header.title')}</PageHeading>

      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-3" aria-labelledby="ai-engine-heading">
          <SectionHeading>
            <span id="ai-engine-heading">{LABEL.engineHeading}</span>
          </SectionHeading>

          <div className="card flex flex-col gap-4 p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3.5">
                <span className="icon-tile">
                  <Cpu size={20} strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="type-label m-0 text-muted">{LABEL.activeProviderHeading}</p>
                  <p className="type-h1 m-0 mt-1 break-words text-[22px]">
                    {activeProvider?.label ?? status.provider}
                  </p>
                </div>
              </div>
              {status.available ? (
                <StatusChip tone="success" icon={CheckCircle2} label={LABEL.providerStatusAvailable} />
              ) : (
                <StatusChip tone="warning" icon={TriangleAlert} label={LABEL.providerStatusUnavailable} strong />
              )}
            </div>

            <p className="type-body m-0 break-words text-muted">{status.detail}</p>

            <dl className="m-0 grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-[140px_minmax(0,1fr)]">
              <dt className="type-label text-muted">{LABEL.modelLabel}</dt>
              <dd className="type-mono m-0 break-all">{status.model}</dd>
              <dt className="type-label text-muted">{LABEL.baseUrlLabel}</dt>
              <dd className="type-mono m-0 break-all">{status.baseUrl}</dd>
              {status.envHint ? (
                <>
                  <dt className="type-label text-muted">{LABEL.envVarLabel}</dt>
                  <dd className="type-body m-0 break-words text-muted">{status.envHint}</dd>
                </>
              ) : null}
            </dl>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="type-h2 m-0 mt-1 text-muted">{LABEL.providersHeading}</h3>
            {providerError ? <AlertPanel tone="danger">{providerError}</AlertPanel> : null}

            {status.providers.map((provider) => (
              <ProviderCard
                key={provider.id}
                provider={provider}
                switching={switchingId === provider.id}
                switchingAny={selectMutation.isPending}
                onActivate={() => activateProvider(provider)}
              />
            ))}
          </div>
        </section>

        <section className="card flex flex-col gap-3 p-5" aria-labelledby="test-connection-heading">
          <SectionHeading>
            <span id="test-connection-heading">{copy('settings.action.test')}</span>
          </SectionHeading>
          <p className="type-body m-0 text-muted">
            Checks that the active provider answers and that its configured model is installed.
          </p>
          <div>
            <Button onClick={runTest} loading={testMutation.isPending} disabled={testMutation.isPending}>
              {copy('settings.action.test')}
            </Button>
          </div>

          {testOutcome?.kind === 'success' ? (
            <AlertPanel tone="success" icon={CheckCircle2}>
              {copy('settings.test.success', {
                provider: testOutcome.provider,
                model: testOutcome.model,
                latencyMs: testOutcome.latencyMs,
              })}
            </AlertPanel>
          ) : null}

          {testOutcome?.kind === 'error' ? (
            <AlertPanel tone="danger" icon={XCircle}>
              {copy('settings.test.error', {
                provider: status.provider,
                causeDetail: testOutcome.message,
              })}
            </AlertPanel>
          ) : null}
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="storage-heading">
          <SectionHeading>
            <span id="storage-heading">{LABEL.storageHeading}</span>
          </SectionHeading>
          <div className="card flex flex-col gap-2 p-5">
            <p className="type-label m-0 text-muted">{LABEL.managedWorkspacesLabel}</p>
            <p className="type-mono m-0 break-all rounded-[12px] bg-fill px-3.5 py-2.5 text-ink">{status.dataDir}</p>
          </div>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="app-info-heading">
          <SectionHeading>
            <span id="app-info-heading">{LABEL.appInfoHeading}</span>
          </SectionHeading>
          <div className="card overflow-hidden">
            <div className="grid grid-cols-1 gap-x-3 gap-y-1 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
              <span className="type-label text-muted">{LABEL.appNameLabel}</span>
              <span className="type-body break-words">{bridge ? 'Beez desktop' : LABEL.webAppName}</span>
            </div>
            <div className="hairline grid grid-cols-1 gap-x-3 gap-y-1 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
              <span className="type-label text-muted">{LABEL.appVersionLabel}</span>
              <span className="type-mono break-all">{bridge?.info.appVersion ?? APP_VERSION}</span>
            </div>
            <div className="hairline grid grid-cols-1 gap-x-3 gap-y-1 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
              <span className="type-label text-muted">{LABEL.platformLabel}</span>
              <span className="type-mono break-all">{bridge?.info.platform ?? 'web'}</span>
            </div>
          </div>
        </section>

        <details className="card group p-5">
          <summary className="type-h2 flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span>{LABEL.envDisclosure}</span>
            <ChevronRight
              size={18}
              strokeWidth={2}
              className="shrink-0 text-muted transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-90"
              aria-hidden="true"
            />
          </summary>
          <p className="type-body m-0 mt-3 text-muted">{LABEL.secretNote}</p>
          <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
            {status.providers
              .filter((provider) => provider.envVar)
              .map((provider) => (
                <li key={provider.id} className="type-body break-words">
                  <span className="type-mono">{provider.envVar}</span>
                  {' · '}
                  {provider.envHint ?? fill(copy('settings.env.unconfigured'), { envVar: provider.envVar ?? '' })}
                </li>
              ))}
          </ul>
        </details>
      </div>
    </div>
  );
}

function ProviderCard({
  provider,
  switching,
  switchingAny,
  onActivate,
}: {
  provider: AiProviderConfigSummary;
  switching: boolean;
  switchingAny: boolean;
  onActivate: () => void;
}) {
  const envGuidance = provider.envVar
    ? provider.envHint ?? copy('settings.env.unconfigured', { envVar: provider.envVar })
    : null;

  return (
    <article
      className={cn('card flex flex-col gap-3 p-5', provider.active && 'border-accent/45 ring-2 ring-accent-soft')}
      aria-label={provider.label}
      data-active={provider.active ? 'true' : 'false'}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="type-h2 m-0 min-w-0 break-words">{provider.label}</h4>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {provider.active ? <StatusChip tone="info" icon={CircleDot} label={LABEL.active} /> : null}
          {provider.configured ? (
            <StatusChip tone="success" icon={CheckCircle2} label={LABEL.providerConfigured} />
          ) : (
            <StatusChip tone="neutral" icon={Info} label={LABEL.providerNotConfigured} />
          )}
        </div>
      </div>

      <dl className="m-0 grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-[140px_minmax(0,1fr)]">
        <dt className="type-label text-muted">{LABEL.modelLabel}</dt>
        <dd className="type-mono m-0 break-all">{provider.model}</dd>
        <dt className="type-label text-muted">{LABEL.baseUrlLabel}</dt>
        <dd className="type-mono m-0 break-all">{provider.baseUrl}</dd>
        {provider.envVar ? (
          <>
            <dt className="type-label text-muted">{LABEL.envVarLabel}</dt>
            <dd className="type-mono m-0 break-all">{provider.envVar}</dd>
          </>
        ) : null}
      </dl>

      {!provider.configured && envGuidance ? (
        <p className="type-label m-0 text-muted">{envGuidance}</p>
      ) : null}

      {!provider.active ? (
        <div>
          <Button
            variant="secondary"
            onClick={onActivate}
            disabled={!provider.configured}
            loading={switching}
            title={!provider.configured && envGuidance ? envGuidance : undefined}
            aria-describedby={!provider.configured ? `provider-env-${provider.id}` : undefined}
          >
            {switching ? LABEL.activatingProvider : LABEL.useProvider}
          </Button>
          {!provider.configured ? (
            <span id={`provider-env-${provider.id}`} className="sr-only">
              {envGuidance}
            </span>
          ) : null}
        </div>
      ) : null}
      {switchingAny && !switching ? <span className="sr-only" aria-live="polite" /> : null}
    </article>
  );
}
