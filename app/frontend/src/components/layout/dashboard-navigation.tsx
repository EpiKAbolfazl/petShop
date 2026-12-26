'use client';

import { useId, useRef, useState } from 'react';
import { Button, ButtonLink } from '../ui/button';

export function DashboardNavigation({
  label,
  links,
  pathname,
}: {
  label: string;
  links: readonly { href: string; label: string }[];
  pathname: string;
}) {
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const active = links.find(
    ({ href }, index) =>
      href === pathname || (index > 0 && pathname.startsWith(`${href}/`)),
  );
  const isOpen = openedPath === pathname;

  function handleClose() {
    setOpenedPath(null);
    trigger.current?.focus();
  }

  return (
    <nav
      aria-label={label}
      className="ui-card dashboard-nav"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) handleClose();
      }}
    >
      <Button
        ref={trigger}
        variant="quiet"
        className="dashboard-nav-toggle"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setOpenedPath(isOpen ? null : pathname)}
      >
        <span>
          <span className="dashboard-nav-label">{label}</span>
          <span>{active?.label}</span>
        </span>
      </Button>
      <ul id={listId} className="dashboard-nav-list" data-open={isOpen}>
        {links.map((link) => (
          <li key={link.href}>
            <ButtonLink
              href={link.href}
              variant="quiet"
              aria-current={link === active ? 'page' : undefined}
              onNavigate={() => {
                if (link.href === pathname && isOpen) handleClose();
                else setOpenedPath(null);
              }}
            >
              {link.label}
            </ButtonLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
