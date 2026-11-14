import { EmptyState, PageHeader } from '../components/ui';

function Placeholder({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <EmptyState title="Coming soon" />
    </>
  );
}

export function TodayPage() {
  return <Placeholder title="Today" subtitle="Your plan for today" />;
}

export function PracticePage() {
  return <Placeholder title="Practice" subtitle="Daily speaking session on the current unit" />;
}

export function VlogPage() {
  return <Placeholder title="Vlog" subtitle="Record a vlog with a live co-host" />;
}

export function ReviewPage() {
  return <Placeholder title="Review" subtitle="Spaced repetition of words and corrections" />;
}

export function ProgressPage() {
  return <Placeholder title="Progress" subtitle="Your improvement over time" />;
}

export function SettingsPage() {
  return <Placeholder title="Settings" subtitle="Level, co-host style and timings" />;
}

export function NotFoundPage() {
  return <Placeholder title="Not found" subtitle="This page does not exist" />;
}
