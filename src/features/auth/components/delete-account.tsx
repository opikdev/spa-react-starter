import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage, isProblem, problemTypes } from '@/lib/api/problem';
import { setServerFieldErrors } from '@/lib/form';
import { useDeleteAccount } from '../hooks';
import { deleteAccountSchema } from '../schema';

export function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  'use no memo';
  const remove = useDeleteAccount();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<{ password: string }>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
  });

  const submit = form.handleSubmit(({ password }) => {
    setFormError(null);
    remove.mutate(password, {
      onSuccess: onDeleted,
      onError: (error) => {
        if (isProblem(error, problemTypes.wrongPassword)) {
          form.setError('password', { message: errorMessage(error) }, { shouldFocus: true });
        } else if (!setServerFieldErrors(error, ['password'], form.setError)) {
          setFormError(errorMessage(error));
        }
      },
    });
  });

  return (
    <section aria-labelledby="delete-account-heading" className="max-w-sm space-y-5">
      <h2 id="delete-account-heading" className="text-base font-semibold">
        Delete your account
      </h2>
      <p>This deletes your account and all your notes. You can’t undo it.</p>
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert variant="destructive">{formError}</Alert>}
        <FormField label="Password to confirm" error={form.formState.errors.password?.message}>
          {(props) => (
            <Input
              type="password"
              autoComplete="current-password"
              {...props}
              {...form.register('password')}
            />
          )}
        </FormField>
        <Button type="submit" variant="destructive" disabled={remove.isPending}>
          {remove.isPending ? 'Deleting…' : 'Delete account'}
        </Button>
      </form>
    </section>
  );
}
