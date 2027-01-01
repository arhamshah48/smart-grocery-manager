import { logError } from "@/lib/logger";

/**
 * Everything that can go wrong and what to tell people about it. Database functions raise
 * these codes as their message, and Supabase Auth's codes are mapped onto them below.
 */
const MESSAGES = {
  unauthenticated: "Your session has ended. Sign in again to continue.",
  forbidden: "Your role in this household doesn't allow that.",
  not_found: "That no longer exists, or you don't have access to it.",
  invalid: "Some of those details aren't valid. Check them and try again.",
  rate_limited: "Too many attempts. Wait a few minutes, then try again.",
  unavailable: "We can't reach the server right now. Check your connection and try again.",
  unexpected: "Something went wrong on our side. Try again in a moment.",

  invalid_credentials: "That email and password don't match an account.",
  email_not_confirmed: "Confirm your email address first, using the link we sent you.",
  account_exists: "An account with this email already exists. Sign in instead.",
  weak_password: "That password is too easy to guess. Try a longer one.",
  same_password: "That's already your password. Choose a different one.",
  link_expired: "That link has expired or was already used. Ask for a new one.",
  signup_disabled: "New accounts are turned off at the moment.",

  captcha_failed: "We couldn't check that you're a person. Reload the page and try again.",

  last_owner: "A household needs at least one owner. Make someone else an owner first.",
  only_owner:
    "You're the only owner of a household that others use. Make someone else an owner first, or delete it.",
  already_member: "That person already belongs to this household.",
  invitation_not_found: "This invitation was cancelled or replaced. Ask for a new link.",
  invitation_expired: "This invitation has expired. Ask for a new link.",
  invitation_email_mismatch: "This invitation was sent to a different email address.",

  not_enough: "There isn't that much left. Someone may have just used some.",
  unit_mismatch: "This product is already measured another way, and weight, volume and items can't be mixed.",
  quantity_too_small: "That amount is too small to record.",
  quantity_unchanged: "That's already the amount we have.",
  cannot_undo: "Something has changed since then, so that can't be undone.",
  location_not_found: "That place no longer exists. Choose another one.",
  location_in_use: "Something is still stored there. Move it or use it up first.",
  product_in_stock: "There is still some left. Use it up or remove it first.",
  required_default: "This one has to stay, so there's always somewhere to put things.",
  name_taken: "That name is already used. Choose another one.",

  file_too_large: "That file is over 4 MB. Take a photo of the receipt instead.",
  file_type: "That kind of file can't be read. Use a JPEG, PNG or WebP photo, or a PDF.",
  bill_unreadable: "We couldn't read that bill. Try a clearer photo, or type the total below.",
  file_unreadable: "That file is damaged or empty. Try another one.",
  files_remain: "The photo couldn't be deleted, so the receipt was kept. Try again.",
  receipt_not_waiting: "Someone else is already working on this receipt.",
  receipt_lines_undecided: "Some lines still need an answer.",
  duplicate_purchase: "You already saved a purchase with this date and total.",
  receipt_remains: "The receipt for this has to be deleted first.",

  money_hidden: "Your household keeps what things cost to fewer people. An owner decides who can see it.",
  too_many_lists: "Twenty lists is the most a household can have. Remove one first.",
  list_full: "There are 300 things on this list, which is the most. Take some off first.",
  prices_off: "Choose a city for store prices first.",
  too_many_price_alerts: "Thirty price alerts is the most a household can have. Remove one first.",
  too_many_recipes: "Two hundred saved recipes is the most a household can have. Delete one first.",
  already_cooked: "This meal is marked as cooked. Undo that first to change it.",
  already_put_away: "Someone has changed the list since you opened this. Go back to it to see what's left.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string; fieldErrors?: Record<string, string> };

const AUTH_CODES: Record<string, ErrorCode> = {
  invalid_credentials: "invalid_credentials",
  email_not_confirmed: "email_not_confirmed",
  user_already_exists: "account_exists",
  email_exists: "account_exists",
  weak_password: "weak_password",
  same_password: "same_password",
  otp_expired: "link_expired",
  flow_state_expired: "link_expired",
  flow_state_not_found: "link_expired",
  bad_code_verifier: "link_expired",
  signup_disabled: "signup_disabled",
  over_request_rate_limit: "rate_limited",
  over_email_send_rate_limit: "rate_limited",
  email_address_invalid: "invalid",
  validation_failed: "invalid",
  captcha_failed: "captcha_failed",
  session_not_found: "unauthenticated",
  session_expired: "unauthenticated",
  reauthentication_needed: "unauthenticated",
};

const POSTGRES_CODES: Record<string, ErrorCode> = {
  "42501": "forbidden",
  "23514": "invalid", // check constraint
  "22003": "invalid", // number out of range
  "22008": "invalid", // date out of range
  "23503": "not_found", // refers to something that isn't there, or isn't in this household
  "23505": "name_taken", // the only unique values people choose are names
  "23502": "invalid", // not null
  "22P02": "invalid", // malformed value, such as a broken ID
  PGRST116: "not_found", // no row where one was expected
  PGRST301: "unauthenticated",
  PGRST303: "unauthenticated",
};

interface SupabaseError {
  name?: string;
  code?: string;
  message?: string;
  status?: number;
}

export function toErrorCode(error: unknown): ErrorCode {
  if (typeof error !== "object" || error === null) return "unexpected";
  const { name, code, message = "", status } = error as SupabaseError;

  if (code === "P0001" && Object.hasOwn(MESSAGES, message)) return message as ErrorCode;
  if (code && Object.hasOwn(AUTH_CODES, code)) return AUTH_CODES[code]!;
  if (code && Object.hasOwn(POSTGRES_CODES, code)) return POSTGRES_CODES[code]!;
  if (name === "AuthSessionMissingError") return "unauthenticated";
  if (status === 429) return "rate_limited";
  if (isUnavailable(error)) return "unavailable";
  return "unexpected";
}

/** True when Supabase couldn't be reached at all, as opposed to saying no. */
export function isUnavailable(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { name, message = "", status } = error as SupabaseError;
  return (
    name === "AuthRetryableFetchError" ||
    (typeof status === "number" && status >= 502 && status <= 504) ||
    /fetch failed|failed to fetch|network|ECONNREFUSED|ETIMEDOUT|TimeoutError/i.test(message)
  );
}

export function failure(code: ErrorCode, fieldErrors?: Record<string, string>) {
  return { ok: false, code, message: MESSAGES[code], ...(fieldErrors && { fieldErrors }) } as const;
}

/** Turns a Supabase error into a result for the interface, and logs the ones nobody expected. */
export function failureFrom(where: string, error: unknown) {
  const code = toErrorCode(error);
  if (code === "unexpected" || code === "unavailable") logError(where, error);
  return failure(code);
}

export function success(): { ok: true; data: undefined };
export function success<T>(data: T): { ok: true; data: T };
export function success<T>(data?: T) {
  return { ok: true, data } as const;
}

/** Thrown while loading a page. The nearest error boundary shows a retry screen. */
export class LoadError extends Error {
  override name = "LoadError";
  constructor(where: string, cause: unknown) {
    super(`Could not load ${where}`);
    logError(where, cause);
  }
}
