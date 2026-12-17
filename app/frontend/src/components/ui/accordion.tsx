'use client';

import { useId, useState, type ReactNode } from 'react';

type AccordionItem = {
  id: string;
  title: string;
  content: ReactNode;
};

function Disclosure({
  item,
  name,
  idPrefix,
}: {
  item: AccordionItem;
  name: string | undefined;
  idPrefix: string | undefined;
}) {
  const generatedId = useId();
  const panelId = idPrefix ? `${idPrefix}-${item.id}` : generatedId;
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <details
      name={name}
      onToggle={(event) => setIsExpanded(event.currentTarget.open)}
    >
      <summary aria-expanded={isExpanded} aria-controls={panelId}>
        {item.title}
      </summary>
      <div id={panelId} className="ui-accordion-content">
        {item.content}
      </div>
    </details>
  );
}

export function Accordion({
  items,
  name,
  idPrefix,
}: {
  items: readonly AccordionItem[];
  name?: string;
  idPrefix?: string;
}) {
  return (
    <div className="ui-accordion">
      {items.map((item) => (
        <Disclosure key={item.id} item={item} name={name} idPrefix={idPrefix} />
      ))}
    </div>
  );
}
