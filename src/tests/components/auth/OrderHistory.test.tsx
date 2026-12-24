import { getDocs } from "firebase/firestore";
import { vi } from "vitest";

import OrderHistory from "../../../components/auth/OrderHistory";
import { render, screen } from "../../test-utils";

vi.mock("../../../firebase/config", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  getDocs: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));

describe("OrderHistory", () => {
  test("lists past orders with items, status and total", async () => {
    const order = {
      user_id: "user-1",
      status: "pending",
      created_at: new Date("2026-02-16T12:00:00Z"),
      items: [
        { id: "a", name: "Dragon Roll", price: 16.99, amount: 2 },
        { id: "b", name: "Edamame", price: 5.99, amount: 1 },
      ],
    };
    vi.mocked(getDocs).mockResolvedValue({
      docs: [{ id: "order-1", data: () => order }],
    } as never);

    render(<OrderHistory userId="user-1" />);

    expect(await screen.findByText("2 × Dragon Roll")).toBeInTheDocument();
    expect(screen.getByText("1 × Edamame")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("$39.97")).toBeInTheDocument();
  });

  test("shows an empty state", async () => {
    vi.mocked(getDocs).mockResolvedValue({ docs: [] } as never);
    render(<OrderHistory userId="user-1" />);
    expect(await screen.findByText(/haven't placed any orders/i)).toBeInTheDocument();
  });

  test("shows a friendly message when loading fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(getDocs).mockRejectedValue(new Error("The query requires an index"));
    render(<OrderHistory userId="user-1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't load your orders/i);
  });
});
