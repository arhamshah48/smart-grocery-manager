import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { changeMemberRoleAction, removeMemberAction } from "@/app/(dashboard)/household/actions";
import { MemberList } from "@/components/household/member-list";
import { failure, success } from "@/lib/errors";
import type { HouseholdRole } from "@/lib/permissions/roles";

vi.mock("@/app/(dashboard)/household/actions", () => ({
  changeMemberRoleAction: vi.fn(),
  removeMemberAction: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

const members = [
  { id: "1", name: "Avery", role: "owner" as const },
  { id: "2", name: "Blake", role: "administrator" as const },
  { id: "3", name: "Priya", role: "member" as const },
];

const show = (myMemberId: string, myRole: HouseholdRole) =>
  render(<MemberList members={members} myMemberId={myMemberId} myRole={myRole} />);

describe("MemberList", () => {
  it("gives members no controls", () => {
    show("3", "member");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("lets administrators manage members, but not each other or the owner", () => {
    show("2", "administrator");
    const role = screen.getByRole("combobox");
    expect(role).toHaveAccessibleName("Role of Priya");
    expect(
      within(role)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Viewer", "Member"]);
  });

  it("doesn't let the only owner step down", () => {
    show("1", "owner");
    expect(screen.queryByRole("combobox", { name: "Role of Avery" })).toBeNull();
  });

  it("changes a role straight away", async () => {
    vi.mocked(changeMemberRoleAction).mockResolvedValue(success());
    show("1", "owner");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Role of Priya" }), "viewer");
    expect(changeMemberRoleAction).toHaveBeenCalledWith({ memberId: "3", role: "viewer" });
  });

  it("asks before removing someone, and stays open to explain a failure", async () => {
    vi.mocked(removeMemberAction).mockResolvedValue(failure("forbidden"));
    const user = userEvent.setup();
    show("1", "owner");
    await user.click(screen.getByRole("button", { name: "Remove Priya" }));
    expect(removeMemberAction).not.toHaveBeenCalled();

    const dialog = screen.getByRole("alertdialog", { name: "Remove Priya?" });
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(removeMemberAction).toHaveBeenCalledWith("3");
    expect(await within(dialog).findByText(/role in this household doesn't allow that/)).toBeVisible();
  });
});
