import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type Credentials,
  deleteAccount,
  logIn,
  logOut,
  register,
  sessionQueryOptions,
} from './api';
import { clearUserData, endSession } from './session';

function useStartSession(start: (credentials: Credentials) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (credentials: Credentials) => {
      await start(credentials);
      clearUserData(queryClient);
      return queryClient.fetchQuery({ ...sessionQueryOptions, staleTime: 0 });
    },
  });
}

export function useLogIn() {
  return useStartSession(logIn);
}

export function useRegister() {
  return useStartSession(async (credentials) => {
    await register(credentials);
    await logIn(credentials);
  });
}

export function useLogOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logOut,
    onSuccess: () => endSession(queryClient),
  });
}

export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => endSession(queryClient),
  });
}
