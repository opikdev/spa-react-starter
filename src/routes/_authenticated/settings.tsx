import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { PageHeading } from '@/components/page-heading';
import { DeleteAccount, sessionQueryOptions } from '@/features/auth';

export const Route = createFileRoute('/_authenticated/settings')({
  component: SettingsPage,
});

function SettingsPage() {
  const { data: user } = useSuspenseQuery(sessionQueryOptions);
  const navigate = useNavigate();

  return (
    <div className="space-y-8">
      <PageHeading>Settings</PageHeading>
      {user && <p className="break-words">{`Logged in as ${user.email}`}</p>}
      <DeleteAccount onDeleted={() => navigate({ to: '/login', replace: true })} />
    </div>
  );
}
