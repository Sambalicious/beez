import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { server } from './server';

// ui-sdk popups use the Popover API, which jsdom does not implement. The
// polyfill keeps popup content visible to Testing Library's role queries.
if (!('showPopover' in HTMLElement.prototype)) {
  Object.defineProperties(HTMLElement.prototype, {
    showPopover: {
      configurable: true,
      value(this: HTMLElement) {
        this.style.display = 'block';
      },
    },
    hidePopover: {
      configurable: true,
      value(this: HTMLElement) {
        this.style.display = 'none';
      },
    },
    togglePopover: {
      configurable: true,
      value(this: HTMLElement, force?: boolean) {
        const next = force ?? this.style.display === 'none';
        this.style.display = next ? 'block' : 'none';
        return next;
      },
    },
  });
}

// Under heavy host load, MSW responses and React commits can take more than the
// 1s Testing Library default. Keep async finders patient; real failures still fail.
configure({ asyncUtilTimeout: 15_000 });

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  window.localStorage.clear();
});

afterAll(() => {
  server.close();
});
