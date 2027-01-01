import type { Instrumentation } from "next";

/**
 * Logs every error nobody handled, in the same shape as `logError`. The address can hold an ID or
 * an invitation, so only the route's pattern is kept. The digest is also on the error page.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const { name, digest } = (typeof error === "object" && error ? error : {}) as {
    name?: string;
    digest?: string;
  };
  // eslint-disable-next-line no-console -- The one place besides the logger, which has no request.
  console.error(
    JSON.stringify({
      level: "error",
      where: `${request.method} ${context.routePath}`,
      kind: context.routeType,
      name,
      digest,
    }),
  );
};
