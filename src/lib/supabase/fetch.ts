const TIMEOUT_MS = 8_000;

/** Gives up on a Supabase that has stopped answering, so people see an error rather than a frozen page. */
export const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
};
