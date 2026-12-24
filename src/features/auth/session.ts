import type { QueryClient } from '@tanstack/react-query';
import { sessionQueryOptions } from './api';

export function clearUserData(queryClient: QueryClient): void {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== sessionQueryOptions.queryKey[0],
  });
}

export function endSession(queryClient: QueryClient): void {
  queryClient.setQueryData(sessionQueryOptions.queryKey, null);
  clearUserData(queryClient);
}
