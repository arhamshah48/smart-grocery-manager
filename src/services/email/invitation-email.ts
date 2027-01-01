import type { Email } from "./email-sender";

interface Invitation {
  to: string;
  link: string;
  householdName: string;
  inviterName: string;
}

/**
 * Names are typed by people, so they never reach the subject, and an address in one is taken out.
 * Otherwise anyone could use an invitation to send their own link to a stranger.
 */
export function invitationEmail({ to, link, householdName, inviterName }: Invitation): Email {
  const inviter = plain(inviterName);
  const household = plain(householdName);
  const invited = `${inviter} invited you to share groceries, shopping and meals in "${household}".`;
  const note = `The link works for 7 days, and only with an account for ${to}. If you don't know ${inviter}, you can ignore this email.`;
  return {
    to,
    subject: "You're invited to a household in Smart Grocery Manager",
    text: `${invited}\n\nJoin the household: ${link}\n\n${note}\n`,
    html: `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 32px 16px; background: #f4f8f2; color: #10231a; font-family: Helvetica, Arial, sans-serif">
    <table role="presentation" align="center" width="100%" style="max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #dfe1dc; border-radius: 8px">
      <tr>
        <td style="padding: 32px">
          <h1 style="margin: 0 0 12px; font-size: 20px; line-height: 28px">Join a household</h1>
          <p style="margin: 0 0 24px; font-size: 15px; line-height: 24px">${escapeHtml(invited)}</p>
          <p style="margin: 0 0 24px">
            <a href="${escapeHtml(link)}" style="display: inline-block; padding: 12px 20px; background: #03663a; color: #ffffff; border-radius: 6px; font-size: 15px; text-decoration: none">Join the household</a>
          </p>
          <p style="margin: 0; font-size: 13px; line-height: 20px; color: #4a5a50">${escapeHtml(note)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>
`,
  };
}

/** One line, without anything a mail program would turn into a link. */
function plain(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .replace(/https?:\/\/|www\./gi, "")
    .replace(/(\w)\.(?=\w)/g, "$1 ")
    .trim();
}

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]!);
