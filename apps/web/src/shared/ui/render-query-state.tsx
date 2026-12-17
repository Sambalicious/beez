import type { UseQueryResult } from '@tanstack/react-query';
import type { JSX } from 'react';

interface QueryStateViews<TData, TError> {
  LoadingStateView: JSX.Element;
  ErrorStateView: JSX.Element | ((error: TError) => JSX.Element);
  showErrorState?: boolean;
  EmptyStateView?: JSX.Element;
  SuccessStateView: (
    query: UseQueryResult<TData, TError> & {
      data: NonNullable<UseQueryResult<TData, TError>['data']>;
    },
  ) => JSX.Element;
  isEmpty?: (data: TData) => boolean;
  isLoading?: boolean;
}

function defaultIsEmpty<TData>(data: TData): boolean {
  if (data === null || data === undefined) return true;
  if (Array.isArray(data)) return data.length === 0;
  return false;
}

export function renderQueryState<TData, TError = Error>(
  query: UseQueryResult<TData, TError>,
  {
    LoadingStateView,
    ErrorStateView,
    EmptyStateView,
    SuccessStateView,
    isEmpty: customIsEmpty,
    showErrorState,
    isLoading = false,
  }: QueryStateViews<TData, TError>,
): JSX.Element {
  if (query.isPending || isLoading) return LoadingStateView;

  if (query.isError || showErrorState) {
    if (typeof ErrorStateView === 'function') return ErrorStateView(query.error as TError);
    return ErrorStateView;
  }

  const isEmpty = customIsEmpty ? customIsEmpty(query.data as TData) : defaultIsEmpty(query.data);
  if (isEmpty && EmptyStateView) return EmptyStateView;

  return SuccessStateView(
    query as UseQueryResult<TData, TError> & {
      data: NonNullable<UseQueryResult<TData, TError>['data']>;
    },
  );
}
