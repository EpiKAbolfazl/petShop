'use client';

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { uiCopy } from '../../content/fa';
import { Button } from './button';

type ModalProps = {
  title: string;
  description?: ReactNode;
  isOpen: boolean;
  isCloseDisabled?: boolean;
  onClose: () => void;
  children: ReactNode;
};

function handleTabKey(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.defaultPrevented) return;

  const dialog = event.currentTarget;
  const focusable = Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]',
    ),
  ).filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(':disabled') &&
      !element.closest('[inert]') &&
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility === 'visible',
  );
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = dialog.ownerDocument.activeElement;

  // Native modal inertness leaves browser chrome in the default tab cycle.
  if (event.shiftKey && active === first && last) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last && first) {
    event.preventDefault();
    first.focus();
  }
}

function Modal({
  title,
  description,
  isOpen,
  isCloseDisabled = false,
  onClose,
  children,
  variant,
}: ModalProps & { variant: 'dialog' | 'drawer' }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    const trigger = dialog.ownerDocument.activeElement;
    dialog.showModal();

    return () => {
      dialog.close();
      if (
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        dialog.ownerDocument.activeElement === dialog.ownerDocument.body
      ) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      className={`ui-modal ui-modal--${variant}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!isCloseDisabled) onClose();
      }}
      onKeyDown={handleTabKey}
    >
      <div className="ui-modal-header">
        <h2 id={titleId}>{title}</h2>
        <Button variant="quiet" disabled={isCloseDisabled} onClick={onClose}>
          {uiCopy.close}
        </Button>
      </div>
      {description && <p id={descriptionId}>{description}</p>}
      {children}
    </dialog>
  );
}

export function Dialog(props: ModalProps) {
  return <Modal {...props} variant="dialog" />;
}

export function Drawer(props: ModalProps) {
  return <Modal {...props} variant="drawer" />;
}
