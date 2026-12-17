'use client';

import { uiCopy } from '../../content/fa';
import { useToastStore } from '../../store/toast-store';
import { Button } from './button';

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts);
  const announcement = useToastStore((state) => state.announcement);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <>
      <div role="status" className="sr-only">
        {announcement && announcement.tone !== 'danger' && (
          <span key={announcement.id}>{announcement.message}</span>
        )}
      </div>
      <div role="alert" className="sr-only">
        {announcement?.tone === 'danger' && (
          <span key={announcement.id}>{announcement.message}</span>
        )}
      </div>
      {toasts.length > 0 && (
        <section
          className="ui-toast-viewport"
          aria-label={uiCopy.notifications}
        >
          {toasts.map(({ id, message, tone }) => (
            <div className={`ui-toast ui-toast--${tone}`} key={id}>
              <p>{message}</p>
              <Button
                variant="quiet"
                aria-label={uiCopy.dismissNotification}
                onClick={() => dismiss(id)}
              >
                {uiCopy.close}
              </Button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
