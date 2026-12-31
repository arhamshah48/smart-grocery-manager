import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as actions from "@/app/(dashboard)/inventory/actions";
import { BatchActions } from "@/components/inventory/batch-actions";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { failure, success } from "@/lib/errors";
import type { InventoryItem } from "@/services/inventory/inventory-service";

vi.mock("@/app/(dashboard)/inventory/actions", () => ({
  consumeAction: vi.fn(),
  correctAction: vi.fn(),
  discardAction: vi.fn(),
  moveAction: vi.fn(),
  removeBatchAction: vi.fn(),
  undoAction: vi.fn(),
  updateBatchAction: vi.fn(),
}));

const FRIDGE = "5d7f3f0a-0a55-4d2c-8a55-0f6a2f7f1c01";
const FREEZER = "5d7f3f0a-0a55-4d2c-8a55-0f6a2f7f1c02";
const paneer: InventoryItem = {
  id: "5d7f3f0a-0a55-4d2c-8a55-0f6a2f7f1c03",
  productId: "5d7f3f0a-0a55-4d2c-8a55-0f6a2f7f1c04",
  productName: "Paneer",
  locationId: FRIDGE,
  locationName: "Refrigerator",
  quantity: 400,
  unit: "g",
  dateType: "best_before",
  useByDate: "2027-01-03",
  daysLeft: 3,
  freshness: "soon",
  purchasedOn: null,
  brand: null,
  price: null,
  currencyCode: null,
  notes: null,
};

function show(canChange = true) {
  render(
    <InventoryProvider
      places={[
        { id: FRIDGE, name: "Refrigerator" },
        { id: FREEZER, name: "Freezer" },
      ]}
      locale="en-CA"
      measurementSystem="metric"
      currencyCode="CAD"
      canSeeMoney
      canChange={canChange}
    >
      <BatchActions item={paneer} />
    </InventoryProvider>,
  );
  return userEvent.setup();
}

async function choose(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("button", { name: "Actions for Paneer, Refrigerator" }));
  await user.click(screen.getByRole("menuitem", { name }));
}

beforeEach(() => vi.clearAllMocks());

describe("BatchActions", () => {
  it("gives viewers nothing to press", () => {
    show(false);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("explains a missing amount without sending anything", async () => {
    const user = show();
    await choose(user, "Use");
    const dialog = screen.getByRole("dialog", { name: "Use Paneer" });
    await user.click(within(dialog).getByRole("button", { name: "Use" }));
    expect(await within(dialog).findByText("Enter an amount.")).toBeVisible();
    expect(actions.consumeAction).not.toHaveBeenCalled();
  });

  it("sends the same request again after a failure, and a new one for a new amount", async () => {
    vi.mocked(actions.consumeAction).mockRejectedValue(new Error("offline"));
    const user = show();
    await choose(user, "Use");
    const dialog = screen.getByRole("dialog");
    const use = within(dialog).getByRole("button", { name: "Use" });
    await user.type(within(dialog).getByLabelText("Amount"), "100");
    await user.click(use);
    await within(dialog).findByRole("alert");
    await user.click(use);
    await vi.waitFor(() => expect(actions.consumeAction).toHaveBeenCalledTimes(2));
    await within(dialog).findByRole("alert");
    await user.type(within(dialog).getByLabelText("Amount"), "5");
    await user.click(use);
    await vi.waitFor(() => expect(actions.consumeAction).toHaveBeenCalledTimes(3));

    const [first, second, third] = vi
      .mocked(actions.consumeAction)
      .mock.calls.map(([request]) => (request as { requestId: string }).requestId);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it("uses all of it in one press", async () => {
    vi.mocked(actions.consumeAction).mockResolvedValue(success({ movementId: "m" }));
    const user = show();
    await choose(user, "Use");
    await user.click(screen.getByRole("button", { name: /^Use all 400/ }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.consumeAction).toHaveBeenCalledWith(expect.objectContaining({ id: paneer.id }), {
      quantity: 400,
      unit: "g",
    });
  });

  it("keeps the dialog open to say there isn't that much", async () => {
    vi.mocked(actions.discardAction).mockResolvedValue(failure("not_enough"));
    const user = show();
    await choose(user, "Throw out");
    const dialog = screen.getByRole("dialog", { name: "Throw out Paneer" });
    await user.click(within(dialog).getByRole("button", { name: "Throw out" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(failure("not_enough").message);
  });

  it("only offers other places to move to, and gives focus back when closed", async () => {
    const user = show();
    await choose(user, "Move");
    const places = within(screen.getByLabelText("Move to")).getAllByRole("option");
    expect(places.map(({ textContent }) => textContent)).toEqual(["Freezer"]);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Actions for Paneer, Refrigerator" })).toHaveFocus();
  });
});
