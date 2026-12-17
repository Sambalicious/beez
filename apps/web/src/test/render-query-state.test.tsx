import { render, screen } from '@testing-library/react';
import type { UseQueryResult } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { renderQueryState } from '../shared/ui/render-query-state';

function query<TData>(overrides: Partial<UseQueryResult<TData>>): UseQueryResult<TData> {
  return {
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    data: undefined,
    ...overrides,
  } as UseQueryResult<TData>;
}

function renderState<TData>(result: UseQueryResult<TData>, options?: { isEmpty?: (data: TData) => boolean }) {
  return render(
    renderQueryState(result, {
      LoadingStateView: <p>Loading view</p>,
      ErrorStateView: (error) => <p>Error view: {error.message}</p>,
      EmptyStateView: <p>Empty view</p>,
      isEmpty: options?.isEmpty,
      SuccessStateView: ({ data }) => <p>Success view: {JSON.stringify(data)}</p>,
    }),
  );
}

describe('renderQueryState', () => {
  it('renders the loading view while pending', () => {
    renderState(query({ isPending: true }));
    expect(screen.getByText('Loading view')).toBeInTheDocument();
  });

  it('renders the loading view when isLoading is forced', () => {
    render(
      renderQueryState(query({ data: { count: 1 } }), {
        LoadingStateView: <p>Loading view</p>,
        ErrorStateView: <p>Error view</p>,
        SuccessStateView: ({ data }) => <p>Success view: {data.count}</p>,
        isLoading: true,
      }),
    );
    expect(screen.getByText('Loading view')).toBeInTheDocument();
  });

  it('renders static and callback error views', () => {
    const error = new Error('Network down');
    const first = renderState(query({ isError: true, error }));
    expect(screen.getByText('Error view: Network down')).toBeInTheDocument();
    first.unmount();

    render(
      renderQueryState(query({ isError: true, error }), {
        LoadingStateView: <p>Loading view</p>,
        ErrorStateView: <p>Static error view</p>,
        SuccessStateView: () => <p>Success view</p>,
      }),
    );
    expect(screen.getByText('Static error view')).toBeInTheDocument();
  });

  it('renders the empty view for empty arrays and null data', () => {
    const arrayQuery = renderState(query({ data: [] as string[] }));
    expect(screen.getByText('Empty view')).toBeInTheDocument();
    arrayQuery.unmount();

    renderState(query({ data: null }));
    expect(screen.getByText('Empty view')).toBeInTheDocument();
  });

  it('supports a custom isEmpty predicate and passes data to the success view', () => {
    const isEmpty = vi.fn((data: { items: string[] }) => data.items.length === 0);
    const empty = renderState(query({ data: { items: [] } }), { isEmpty });
    expect(screen.getByText('Empty view')).toBeInTheDocument();
    expect(isEmpty).toHaveBeenCalledWith({ items: [] });
    empty.unmount();

    renderState(query({ data: { items: ['one'] } }), { isEmpty });
    expect(screen.getByText('Success view: {"items":["one"]}')).toBeInTheDocument();
  });

  it('shows the success view for a non-empty array', () => {
    renderState(query({ data: ['one', 'two'] }));
    expect(screen.getByText('Success view: ["one","two"]')).toBeInTheDocument();
  });
});
