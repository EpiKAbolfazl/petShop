'use client';

import type { CustomerAddress, CustomerAddressInput } from '@petshop/contracts';
import { useEffect, useId, useRef, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Card } from '../../components/ui/surfaces';
import { customerCopy, uiCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { normalizeDigits } from '../auth/auth-form-data';
import { CustomerError } from './dashboard-feedback';

const copy = customerCopy.addresses;

export function AddressForm({
  address,
  error,
  isPending,
  onCancel,
  onSave,
}: {
  address: CustomerAddress | null;
  error: unknown;
  isPending: boolean;
  onCancel: () => void;
  onSave: (input: CustomerAddressInput) => void;
}) {
  const textareaId = useId();
  const recipient = useRef<HTMLInputElement>(null);
  const fields = error instanceof ApiError ? error.fields : undefined;
  const fieldError = (name: string) =>
    fields?.[name] ? customerCopy.errors.invalidField : undefined;
  const postalError = fieldError('postalAddress');

  useEffect(() => {
    recipient.current?.focus();
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    onSave({
      recipientName: field('recipientName'),
      mobile: normalizeDigits(field('mobile')),
      province: field('province'),
      city: field('city'),
      postalAddress: field('postalAddress'),
      postalCode: normalizeDigits(field('postalCode')),
      label: field('label') || null,
      isDefault: address?.isDefault || form.has('isDefault'),
    });
  }

  return (
    <Card className="space-y-4 p-4 sm:p-6">
      <h2 className="text-xl font-bold">{address ? copy.edit : copy.add}</h2>
      <form noValidate onSubmit={handleSubmit} aria-busy={isPending}>
        <fieldset
          disabled={isPending}
          className="grid min-w-0 items-start gap-4 sm:grid-cols-2"
        >
          <Input
            ref={recipient}
            name="recipientName"
            label={copy.recipientName}
            defaultValue={address?.recipientName}
            error={fieldError('recipientName')}
            maxLength={160}
            autoComplete="shipping name"
            required
          />
          <Input
            name="mobile"
            type="tel"
            dir="ltr"
            autoComplete="shipping tel"
            label={copy.mobile}
            defaultValue={address?.mobile}
            error={fieldError('mobile')}
            required
          />
          <Input
            name="province"
            label={copy.province}
            defaultValue={address?.province}
            error={fieldError('province')}
            maxLength={100}
            autoComplete="shipping address-level1"
            required
          />
          <Input
            name="city"
            label={copy.city}
            defaultValue={address?.city}
            error={fieldError('city')}
            maxLength={100}
            autoComplete="shipping address-level2"
            required
          />
          <div className="ui-field sm:col-span-2">
            <label htmlFor={textareaId}>{copy.postalAddress}</label>
            <textarea
              id={textareaId}
              name="postalAddress"
              className="ui-input min-h-24"
              autoComplete="shipping street-address"
              defaultValue={address?.postalAddress}
              maxLength={1000}
              aria-invalid={Boolean(postalError)}
              aria-describedby={postalError ? `${textareaId}-error` : undefined}
              required
            />
            {postalError && (
              <span
                id={`${textareaId}-error`}
                className="ui-field-error"
                role="alert"
              >
                {postalError}
              </span>
            )}
          </div>
          <Input
            name="postalCode"
            label={copy.postalCode}
            dir="ltr"
            inputMode="numeric"
            autoComplete="shipping postal-code"
            defaultValue={address?.postalCode}
            error={fieldError('postalCode')}
            hint={copy.postalCodeHint}
            maxLength={10}
            required
          />
          <Input
            name="label"
            label={copy.label}
            defaultValue={address?.label ?? ''}
            error={fieldError('label')}
            maxLength={80}
          />
          <label className="flex min-h-11 items-center gap-2 sm:col-span-2">
            <input
              type="checkbox"
              name="isDefault"
              className="size-5 accent-brand-primary"
              defaultChecked={address?.isDefault}
              disabled={address?.isDefault}
            />
            {copy.default}
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit">
              {isPending ? customerCopy.saving : customerCopy.save}
            </Button>
            <Button variant="secondary" onClick={onCancel}>
              {uiCopy.close}
            </Button>
          </div>
        </fieldset>
      </form>
      {Boolean(error) && <CustomerError error={error} />}
    </Card>
  );
}
