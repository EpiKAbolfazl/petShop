// @vitest-environment jsdom

import { useQueryClient } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorRecovery } from '../src/components/layout/error-recovery';
import { Accordion } from '../src/components/ui/accordion';
import { Button } from '../src/components/ui/button';
import { Input } from '../src/components/ui/input';
import { Dialog, Drawer } from '../src/components/ui/modal';
import { Pagination } from '../src/components/ui/pagination';
import { ToastViewport } from '../src/components/ui/toasts';
import { feedbackCopy, uiCopy } from '../src/content/fa';
import { ApiError } from '../src/lib/api/client';
import { QueryProvider } from '../src/providers/query-provider';
import { useToastStore } from '../src/store/toast-store';

afterEach(() => {
  cleanup();
  useToastStore.setState(useToastStore.getInitialState());
  vi.unstubAllGlobals();
});

describe('design system', () => {
  it('associates input labels, hints and errors and keeps buttons from submitting by default', () => {
    render(
      <form>
        <Input
          label="Email"
          type="email"
          required
          hint="Use your account email."
          error="Enter a valid email."
        />
        <Button>Close</Button>
      </form>,
    );
    const input = screen.getByRole('textbox', { name: 'Email' });
    const descriptionIds = input.getAttribute('aria-describedby')?.split(' ');

    expect(
      descriptionIds?.map((id) => document.getElementById(id)?.textContent),
    ).toEqual(['Use your account email.', 'Enter a valid email.']);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.hasAttribute('required')).toBe(true);
    expect(screen.getByText(`(${uiCopy.required})`)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Enter a valid email.');
    expect(
      screen.getByRole('button', { name: 'Close' }).getAttribute('type'),
    ).toBe('button');
  });

  it('renders native accordion disclosure and preserves a caller-provided group name', () => {
    render(
      <Accordion
        name="faq"
        items={[
          {
            id: 'shipping',
            title: 'Shipping',
            content: 'Delivery information',
          },
        ]}
      />,
    );
    const summary = screen.getByText('Shipping');
    const disclosure = summary.closest('details');

    expect(disclosure?.getAttribute('name')).toBe('faq');
    expect(disclosure?.open).toBe(false);
    fireEvent.click(summary);
    expect(disclosure?.open).toBe(true);
  });

  it.each([Dialog, Drawer])(
    'opens the modal, wraps focus, and closes it when dismissed',
    (Modal) => {
      // jsdom leaves the native top-layer methods to the browser.
      const showModal = vi.fn(function (this: HTMLDialogElement) {
        this.open = true;
      });
      const close = vi.fn(function (this: HTMLDialogElement) {
        this.open = false;
      });
      const prototype = HTMLDialogElement.prototype;
      const methods = Object.getOwnPropertyDescriptors(prototype);
      Object.defineProperties(prototype, {
        showModal: { value: showModal, configurable: true },
        close: { value: close, configurable: true },
      });
      const rect = new DOMRect(0, 0, 44, 44);
      const clientRects = vi
        .spyOn(HTMLElement.prototype, 'getClientRects')
        .mockReturnValue(Object.assign([rect], { item: () => rect }));

      function Example() {
        const [isOpen, setIsOpen] = useState(false);
        return (
          <>
            <Button onClick={() => setIsOpen(true)}>Open</Button>
            <Modal
              title="Orders"
              description="Order details"
              isOpen={isOpen}
              onClose={() => setIsOpen(false)}
            >
              <a href="/orders">Open orders</a>
            </Modal>
          </>
        );
      }

      try {
        render(<Example />);
        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        const modal = screen.getByRole('dialog', {
          name: 'Orders',
          description: 'Order details',
        });
        expect(showModal).toHaveBeenCalledOnce();
        const closeButton = within(modal).getByRole('button', {
          name: uiCopy.close,
        });
        const lastLink = within(modal).getByRole('link', {
          name: 'Open orders',
        });
        closeButton.focus();
        fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(lastLink);
        fireEvent.keyDown(lastLink, { key: 'Tab' });
        expect(document.activeElement).toBe(closeButton);
        fireEvent(modal, new Event('cancel', { cancelable: true }));
        expect(close).toHaveBeenCalledOnce();
        expect(screen.queryByRole('dialog')).toBeNull();
      } finally {
        cleanup();
        clientRects.mockRestore();
        Reflect.deleteProperty(prototype, 'showModal');
        Reflect.deleteProperty(prototype, 'close');
        Object.defineProperties(prototype, methods);
      }
    },
  );

  it('keeps search parameters in pagination and announces the current page', () => {
    render(
      <Pagination
        page={4}
        totalPages={24}
        getHref={(page) => `/products?q=cat&page=${page}`}
      />,
    );
    const navigation = screen.getByRole('navigation', {
      name: uiCopy.pagination,
    });
    const current = within(navigation).getByRole('link', { current: 'page' });

    expect(current.getAttribute('href')).toBe('/products?q=cat&page=4');
    expect(
      within(navigation)
        .getByRole('link', { name: uiCopy.nextPage })
        .getAttribute('href'),
    ).toBe('/products?q=cat&page=5');
  });

  it('announces and dismisses notifications without a timer', () => {
    render(<ToastViewport />);
    act(() => useToastStore.getState().show('Saved', 'success'));
    expect(screen.getByRole('status').textContent).toBe('Saved');
    const notifications = screen.getByRole('region', {
      name: uiCopy.notifications,
    });
    fireEvent.click(
      within(notifications).getByRole('button', {
        name: uiCopy.dismissNotification,
      }),
    );
    expect(
      screen.queryByRole('region', { name: uiCopy.notifications }),
    ).toBeNull();
  });

  it('does not retry a rejected client request', async () => {
    const { result } = renderHook(useQueryClient, { wrapper: QueryProvider });
    const error = new ApiError(403, {
      code: 'FORBIDDEN',
      message: 'Access denied.',
      requestId: 'request-6',
    });
    const queryFn = vi.fn().mockRejectedValue(error);
    const queryKey = ['permission-test'];

    try {
      await expect(
        result.current.fetchQuery({ queryKey, queryFn }),
      ).rejects.toBe(error);
      expect(queryFn).toHaveBeenCalledOnce();
    } finally {
      result.current.removeQueries({ queryKey });
    }
  });

  it('provides recovery and a safe reference on failure', () => {
    const retry = vi.fn();
    const error = new ApiError(500, {
      code: 'INTERNAL_ERROR',
      message: 'Internal details',
      requestId: 'request-5',
    });
    render(<ErrorRecovery error={error} retry={retry} />);

    expect(
      screen.getByRole('heading', { name: feedbackCopy.error.title }),
    ).toBeTruthy();
    expect(screen.getByText('request-5').getAttribute('dir')).toBe('ltr');
    expect(screen.queryByText('Internal details')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: feedbackCopy.error.retry }),
    );
    expect(retry).toHaveBeenCalledOnce();
  });
});
