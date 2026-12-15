import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { AppProviders } from '../app/providers';
import { AppRoutes } from '../app/app-routes';

export function renderApp(initialPath = '/') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });
  const utils = render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppProviders client={client}>
        <AppRoutes />
      </AppProviders>
    </MemoryRouter>,
  );
  return { ...utils, client };
}

export { screen, waitFor, within, act } from '@testing-library/react';
