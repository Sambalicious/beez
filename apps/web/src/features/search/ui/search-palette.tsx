import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SearchResultKind } from '@beez/contracts';
import { copy } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { Dialog } from '../../../shared/ui/dialog';
import { TextField } from '../../../shared/ui/field';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import {
  SEARCH_KIND_LABEL_KEYS,
  searchResultHref,
  splitSnippet,
} from '../domain/search-links';
import { useWorkspaceSearch } from '../hooks/useWorkspaceSearch';

const DEBOUNCE_MS = 150;

interface SearchPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
}

export function SearchPalette({ open, onOpenChange, workspaceId }: SearchPaletteProps) {
  const [input, setInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setInput('');
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(input.trim());
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [input, open]);

  const trimmedInput = input.trim();
  const query = debouncedQuery;
  const enabled = open && Boolean(workspaceId) && query.length > 0;
  const searchQuery = useWorkspaceSearch(workspaceId ?? undefined, query, enabled);
  const waitingForDebounce = trimmedInput.length > 0 && trimmedInput !== query;

  const loadingView = (
    <div className="flex flex-col gap-2" aria-label={copy('search.loading')}>
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <p className="type-label m-0 text-muted" role="status" aria-live="polite">
        {copy('search.loading')}
      </p>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={copy('search.title')}>
      <div className="flex flex-col gap-4">
        {!workspaceId ? (
          <p className="type-body m-0 text-muted">{copy('search.noWorkspace')}</p>
        ) : (
          <>
            <TextField
              label={copy('search.input.label')}
              value={input}
              placeholder={copy('search.input.placeholder')}
              maxLength={200}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setInput(event.target.value)}
            />
            <div aria-live="polite">
              {trimmedInput.length === 0 ? (
                <p className="type-body m-0 text-muted">{copy('search.hint')}</p>
              ) : waitingForDebounce ? (
                loadingView
              ) : (
                renderQueryState(searchQuery, {
                  LoadingStateView: loadingView,
                  ErrorStateView: (error) => (
                    <ErrorPanel
                      message={copy('search.error')}
                      onRetry={() => {
                        void searchQuery.refetch();
                      }}
                    >
                      <p className="type-label m-0 mt-1">{errorMessage(error, '')}</p>
                    </ErrorPanel>
                  ),
                  EmptyStateView: (
                    <div className="rounded-[16px] bg-fill px-4 py-6 text-center">
                      <p className="type-body m-0 break-words text-muted">
                        {copy('search.empty', { query })}
                      </p>
                    </div>
                  ),
                  isEmpty: (data) => data.results.length === 0,
                  SuccessStateView: ({ data }) => (
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {data.results.map((result) => (
                        <li key={`${result.kind}:${result.path}`}>
                          <Link
                            to={searchResultHref(workspaceId, result)}
                            onClick={() => onOpenChange(false)}
                            className="block rounded-[14px] border border-transparent bg-fill p-3.5 no-underline transition-colors duration-150 ease-[var(--ease-out)] hover:border-line hover:bg-fill-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                          >
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="type-label rounded-full bg-raised px-2.5 py-0.5 font-medium text-muted">
                                {copy(SEARCH_KIND_LABEL_KEYS[result.kind as SearchResultKind])}
                              </span>
                              <span className="type-mono break-all text-muted">{result.path}</span>
                            </span>
                            <span className="type-h2 m-0 mt-1.5 block break-words text-[16px] text-ink">
                              {result.title}
                            </span>
                            {result.snippet ? (
                              <span className="type-body mt-1 block break-words text-muted">
                                {splitSnippet(result.snippet).map((segment, index) =>
                                  segment.highlighted ? (
                                    <mark
                                      key={index}
                                      className="rounded-[3px] bg-accent-soft px-0.5 font-semibold text-ink"
                                    >
                                      {segment.text}
                                    </mark>
                                  ) : (
                                    <span key={index}>{segment.text}</span>
                                  ),
                                )}
                              </span>
                            ) : null}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ),
                })
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
