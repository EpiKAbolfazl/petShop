// @vitest-environment jsdom

import type {
  AdminProductImages,
  AdminProductSummary,
} from '@petshop/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminImageCopy as copy,
  feedbackCopy,
  uiCopy,
} from '../src/content/fa';
import { adminApi } from '../src/features/admin/admin-api';
import { ProductImagesDialog } from '../src/features/admin/admin-product-images';
import { useAdmin } from '../src/features/admin/admin-shell';
import { ApiError } from '../src/lib/api/client';

vi.mock('../src/features/admin/admin-shell', () => ({ useAdmin: vi.fn() }));

const product: AdminProductSummary = {
  id: 'product',
  title: 'Image fixture',
  slug: 'fixture',
  category: { id: 'category', name: 'Category', isAvailable: true },
  priceToman: '100',
  stockQuantity: 4,
  status: 'active',
  isFeatured: false,
  revision: 'product-revision',
};

function imageResponse(ids: string[]) {
  return {
    success: true as const,
    meta: null,
    requestId: null,
    data: {
      revision: `revision-${ids.join(',')}`,
      images: ids.map((id, sortOrder) => ({
        id,
        storageKey: `uploads/${id}.webp`,
        sortOrder,
        altText: id,
        isPrimary: sortOrder === 0,
      })),
    } satisfies AdminProductImages,
  };
}

function apiError(code: string, status = 400) {
  return new ApiError(status, {
    code,
    message: 'Fixture error',
    requestId: null,
  });
}

function renderDialog(ids: string[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  type AdminApi = ReturnType<typeof adminApi>;
  const api = {
    ...adminApi(client, 'admin'),
    productImages: vi
      .fn<AdminApi['productImages']>()
      .mockResolvedValue(imageResponse(ids).data),
    uploadProductImage: vi.fn<AdminApi['uploadProductImage']>(),
    reorderProductImages: vi.fn<AdminApi['reorderProductImages']>(),
    removeProductImage: vi.fn<AdminApi['removeProductImage']>(),
  };
  vi.mocked(useAdmin).mockReturnValue({
    api,
    client,
    userId: 'admin',
  });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <ProductImagesDialog product={product} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { api, client, onClose };
}

function row(id: string) {
  const item = screen
    .getAllByRole('listitem')
    .find((element) => element.dataset.imageId === id);
  if (!item) throw new Error(`Missing image row ${id}`);
  return within(item);
}

function press(button: HTMLElement) {
  button.focus();
  fireEvent.click(button);
}

beforeEach(() => {
  // jsdom does not implement the modal top layer or file object URLs.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL() {
        return 'blob:fixture';
      }
      static override revokeObjectURL() {}
    },
  );
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  vi.unstubAllGlobals();
});

describe('administrator image gallery', () => {
  it('associates file errors with the input and preserves upload data for retry', async () => {
    const { api, onClose } = renderDialog([]);
    await screen.findByText(copy.empty);
    const form = within(screen.getByRole('form', { name: copy.add }));
    const input = form.getByLabelText<HTMLInputElement>(copy.file);
    const alt = form.getByLabelText<HTMLInputElement>(copy.altText);
    const upload = form.getByRole('button', { name: copy.upload });
    const close = screen.getByRole<HTMLButtonElement>('button', {
      name: uiCopy.close,
    });
    const dialog = screen.getByRole('dialog');
    expect(
      input.compareDocumentPosition(screen.getByText(copy.gallery)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      document.getElementById(alt.getAttribute('aria-describedby')!)
        ?.textContent,
    ).toBe(copy.altTextHint);
    const file = new File(['image'], 'fixture.webp', { type: 'image/webp' });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.change(alt, { target: { value: 'A green collar' } });

    const response = Promise.withResolvers<never>();
    api.uploadProductImage
      .mockReturnValueOnce(response.promise)
      .mockResolvedValueOnce(imageResponse(['new']));
    press(upload);
    await form.findByText(copy.uploading);
    expect(document.activeElement).toBe(upload);
    expect(close.disabled).toBe(true);
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => response.reject(apiError('INVALID_IMAGE_FORMAT')));

    const error = await form.findByRole('alert');
    expect(error.textContent).toBe(copy.invalidFormat);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(
      error.id,
    );
    expect(input.files?.[0]).toBe(file);
    expect(alt.value).toBe('A green collar');
    expect(close.disabled).toBe(false);

    press(upload);
    await form.findByText(copy.uploaded);
    expect(api.uploadProductImage.mock.calls).toEqual([
      [product.id, 'revision-', file, 'A green collar'],
      [product.id, 'revision-', file, 'A green collar'],
    ]);
    expect(alt.value).toBe('');
    expect(form.queryByText(file.name)).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('preserves row focus through feedback, boundary moves, and deletion', async () => {
    const { api } = renderDialog(['first', 'second', 'third']);
    await screen.findByText('second');
    const move = row('second').getByRole('button', {
      name: copy.moveEarlier('second'),
    });
    const response = Promise.withResolvers<ReturnType<typeof imageResponse>>();
    api.reorderProductImages.mockReturnValueOnce(response.promise);
    press(move);
    await row('second').findByText(copy.savingOrder);
    expect(document.activeElement).toBe(move);
    await act(async () =>
      response.resolve(imageResponse(['second', 'first', 'third'])),
    );
    await row('second').findByText(copy.reordered);
    expect(document.activeElement).toBe(
      row('second').getByRole('button', { name: copy.moveLater('second') }),
    );

    const remove = row('first').getByRole('button', {
      name: copy.removeNamed('first'),
    });
    press(remove);
    const cancel = row('first').getByRole('button', {
      name: copy.cancelNamed('first'),
    });
    expect(document.activeElement).toBe(cancel);
    press(cancel);
    expect(document.activeElement).toBe(
      row('first').getByRole('button', { name: copy.removeNamed('first') }),
    );

    press(
      row('first').getByRole('button', { name: copy.removeNamed('first') }),
    );
    const confirm = row('first').getByRole('button', {
      name: copy.confirmNamed('first'),
    });
    const removal = Promise.withResolvers<ReturnType<typeof imageResponse>>();
    api.removeProductImage.mockReturnValueOnce(removal.promise);
    press(confirm);
    await row('first').findByText(copy.removing);
    expect(document.activeElement).toBe(confirm);
    await act(async () => removal.resolve(imageResponse(['second', 'third'])));
    await row('third').findByText(copy.removed);
    expect(document.activeElement).toBe(
      row('third').getByRole('button', { name: copy.removeNamed('third') }),
    );
    expect(screen.queryByText('first', { exact: true })).toBeNull();
  });

  it('keeps stale and failed operations next to the affected controls', async () => {
    const { api } = renderDialog(['first', 'second']);
    await screen.findByText('second');
    api.reorderProductImages.mockRejectedValueOnce(
      apiError('PRODUCT_IMAGES_CHANGED', 409),
    );
    const move = row('second').getByRole('button', {
      name: copy.moveEarlier('second'),
    });
    press(move);
    expect((await row('second').findByRole('alert')).textContent).toBe(
      copy.changed,
    );
    expect(document.activeElement).toBe(move);

    press(row('second').getByRole('button', { name: copy.reload }));
    const remove = row('second').getByRole('button', {
      name: copy.removeNamed('second'),
    });
    await waitFor(() => expect(document.activeElement).toBe(remove));
    api.removeProductImage.mockRejectedValueOnce(new Error('Unavailable'));
    press(remove);
    press(
      row('second').getByRole('button', { name: copy.confirmNamed('second') }),
    );
    expect((await row('second').findByRole('alert')).textContent).toBe(
      feedbackCopy.error.description,
    );
  });

  it('keeps reload available if a background refetch removes the stale row', async () => {
    const { api, client } = renderDialog(['first', 'second']);
    await screen.findByText('second');
    api.removeProductImage.mockRejectedValueOnce(
      apiError('PRODUCT_IMAGES_CHANGED', 409),
    );
    press(
      row('second').getByRole('button', { name: copy.removeNamed('second') }),
    );
    press(
      row('second').getByRole('button', { name: copy.confirmNamed('second') }),
    );
    await row('second').findByText(copy.changed);
    press(
      row('second').getByRole('button', { name: copy.cancelNamed('second') }),
    );
    expect(document.activeElement).toBe(
      row('second').getByRole('button', { name: copy.reload }),
    );

    api.productImages.mockResolvedValue(imageResponse(['first']).data);
    await act(async () => client.refetchQueries());
    const gallery = within(screen.getByRole('region', { name: copy.gallery }));
    await waitFor(() => expect(gallery.queryByText('second')).toBeNull());
    expect(gallery.getByRole('alert').textContent).toBe(copy.changed);
    press(gallery.getByRole('button', { name: copy.reload }));
    await waitFor(() => expect(gallery.queryByRole('alert')).toBeNull());
    expect(
      row('first').getByRole<HTMLButtonElement>('button', {
        name: copy.removeNamed('first'),
      }).disabled,
    ).toBe(false);
  });

  it('reports preview failures beside the selected file and saved image', async () => {
    renderDialog(['first']);
    await screen.findByText('first');
    const form = within(screen.getByRole('form', { name: copy.add }));
    const input = form.getByLabelText(copy.file);
    fireEvent.change(input, {
      target: {
        files: [new File(['broken'], 'broken.webp', { type: 'image/webp' })],
      },
    });
    fireEvent.error(
      form
        .getByText('broken.webp')
        .parentElement!.parentElement!.querySelector('img')!,
    );
    expect(form.getByText(copy.previewError)).toBeTruthy();
    fireEvent.error(
      screen
        .getByText('first', { exact: true })
        .closest('li')!
        .querySelector('img')!,
    );
    expect(row('first').getByText(copy.previewError)).toBeTruthy();
  });
});
