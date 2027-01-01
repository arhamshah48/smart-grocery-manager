import { z } from "zod";

/** Keep in step with `minimum_password_length` in supabase/config.jsonc and the hosted project. */
export const PASSWORD_MIN_LENGTH = 10;

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter an email address like name@example.com."));

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  // bcrypt ignores everything after 72 bytes, so a longer password would be weaker than it looks.
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use 72 characters or fewer.");

export const displayName = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(80, "Use 80 characters or fewer.");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z.object({ displayName, email, password: newPassword });

export const emailOnlySchema = z.object({ email });

export const updatePasswordSchema = z.object({ password: newPassword });

export const updateProfileSchema = z.object({ displayName });

export const deleteAccountSchema = z.object({ password: z.string().min(1, "Enter your password.").max(200) });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
