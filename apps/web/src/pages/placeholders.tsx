import { EmptyState, PageHeader } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Not found" subtitle="This page does not exist" />
      <EmptyState title="Nothing here" />
    </>
  );
}
