import "server-only";
import { emailEnv } from "@/lib/env";
import { logError } from "@/lib/logger";

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Sends one email. False when it couldn't, which is logged without the address. */
export type EmailSender = (email: Email) => Promise<boolean>;

/** Nothing until an email service is set up. Account emails are sent by Supabase, not by this. */
export function emailSender(): EmailSender | undefined {
  const settings = emailEnv();
  return settings && resendSender(settings);
}

const TIMEOUT_MS = 6_000;

function resendSender({ apiKey, from, url }: NonNullable<ReturnType<typeof emailEnv>>): EmailSender {
  return async (email) => {
    try {
      const response = await fetch(`${url}/emails`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, ...email }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) logError("email.send", { name: "EmailRefused", status: response.status });
      return response.ok;
    } catch (error) {
      logError("email.send", error);
      return false;
    }
  };
}
