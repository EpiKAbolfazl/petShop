import { StatusPage } from '../components/layout/status-page';
import { ButtonLink } from '../components/ui/button';
import { feedbackCopy, storefrontCopy } from '../content/fa';

export default function Forbidden() {
  return (
    <StatusPage
      {...feedbackCopy.forbidden}
      actions={<ButtonLink href="/">{storefrontCopy.home}</ButtonLink>}
    />
  );
}
