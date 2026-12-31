import { describe, expect, it } from "vitest";
import {
  anonymousClient,
  createHousehold,
  createPerson,
  emailedLink,
  newEmail,
  PASSWORD,
} from "../support/local-supabase";

describe("accounts", () => {
  it("creates a profile with the name given at sign-up", async () => {
    const person = await createPerson("Noor Haddad");
    const { data } = await person.client.from("profiles").select("id, display_name");
    expect(data).toEqual([{ id: person.id, display_name: "Noor Haddad" }]);
  });

  it("refuses to sign anyone in until the address is confirmed", async () => {
    const email = newEmail("unconfirmed");
    const client = anonymousClient();
    await client.auth.signUp({ email, password: PASSWORD });
    const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
    expect(error?.code).toBe("email_not_confirmed");
  });

  it("answers the same way for an address that already has an account", async () => {
    const person = await createPerson("Taken");
    const { data, error } = await anonymousClient().auth.signUp({ email: person.email, password: PASSWORD });
    expect(error).toBeNull();
    expect(data.session).toBeNull();
  });

  it("refuses short passwords even when the form is bypassed", async () => {
    const { error } = await anonymousClient().auth.signUp({
      email: newEmail("short"),
      password: "ninechars",
    });
    expect(error?.code).toBe("weak_password");
  });

  it("sends a confirmation link that keeps the page to return to", async () => {
    const email = newEmail("returning");
    await anonymousClient().auth.signUp({
      email,
      password: PASSWORD,
      options: { emailRedirectTo: "http://localhost:3000/auth/confirm?next=%2Finvite%2Fabc" },
    });
    const link = new URL(await emailedLink(email));
    expect(link.origin + link.pathname).toBe("http://localhost:3000/auth/confirm");
    expect(new URL(link.searchParams.get("redirect_to")!).searchParams.get("next")).toBe("/invite/abc");
  });

  it("gives no extra rights to someone who edits their own account details", async () => {
    const [owner, outsider] = await Promise.all([createPerson("Owner"), createPerson("Outsider")]);
    const householdId = await createHousehold(owner, "Private");
    await outsider.client.auth.updateUser({ data: { role: "owner", household_id: householdId } });
    await outsider.client.auth.refreshSession();
    const { data } = await outsider.client.from("households").select("id");
    expect(data).toEqual([]);
  });
});
