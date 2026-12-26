import { uiCopy } from '../../content/fa';

export function SkipLink({ target }: { target: string }) {
  return (
    <a href={`#${target}`} className="ui-skip-link">
      {uiCopy.skipNavigation}
    </a>
  );
}
