import { StatusPage } from '../components/layout/status-page';
import { ButtonLink } from '../components/ui/button';
import { feedbackCopy, storefrontCopy } from '../content/fa';

export default function NotFound() {
  return (
    <StatusPage
      {...feedbackCopy.notFound}
      actions={
        <>
          <ButtonLink href="/">{storefrontCopy.home}</ButtonLink>
          <ButtonLink href="/products" variant="secondary">
            {storefrontCopy.products}
          </ButtonLink>
        </>
      }
    />
  );
}
