import userEvent from "@testing-library/user-event";
import * as firestore from "firebase/firestore";
import { useEffect } from "react";
import { vi } from "vitest";

import { render, screen } from "../../test-utils";

// Mock Firebase
vi.mock("../../../firebase/config", () => ({
  db: {},
  auth: { currentUser: { uid: 'test-user' } },
}));

vi.mock("firebase/auth", () => ({
  getAuth: vi.fn(),
  signInAnonymously: vi.fn(() => Promise.resolve()),
  onAuthStateChanged: vi.fn(() => () => {}),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  addDoc: vi.fn(() => Promise.resolve({ id: 'test-order-id' })),
  serverTimestamp: vi.fn(),
  getFirestore: vi.fn(),
  FirestoreError: class extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
}));

import { type NextOrObserver, onAuthStateChanged, type User } from "firebase/auth";
import { addDoc, FirestoreError } from "firebase/firestore";

import Cart from "../../../components/cart/Cart";
import { useCart } from "../../../components/cart/cart-context/CartContext";
import { type CartItemType, MAX_ORDER_ITEMS } from "../../../components/cart/CartTypes";
import { render, screen } from "../../test-utils";

const item: CartItemType = {
  id: "item-1",
  name: "Sushi Roll",
  price: 12.5,
  amount: 1
};

const CartHarness = ({ items = [item] }: { items?: CartItemType[] }) => {
  const { updateCart, toggleCart } = useCart();

  useEffect(() => {
    updateCart(items);
    toggleCart();
    // Fill the cart once, when the harness mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Cart />;
};

describe("Cart", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("shows success message after submitting order", async () => {
    const user = userEvent.setup();
    
    render(
      <CartHarness />,
      { includeAuth: true, includeCart: true }
    );

    await user.click(screen.getByRole("button", { name: /submit order/i }));
    expect(
      await screen.findByText(/order submitted successfully/i)
    ).toBeInTheDocument();
    expect(firestore.addDoc).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ user_id: "test-user", items: [item] })
    );
  });

  test("shows error message when submission fails", async () => {
    const user = userEvent.setup();
    vi.mocked(firestore.addDoc).mockRejectedValueOnce(new Error("Network unavailable"));
    
    render(
      <CartHarness />,
      { includeAuth: true, includeCart: true }
    );

    await user.click(screen.getByRole("button", { name: /submit order/i }));

    expect(
      await screen.findByText(/network unavailable/i)
    ).toBeInTheDocument();
  });

  test("removes item from cart when delete button is clicked", async () => {
    const user = userEvent.setup();

    render(
      <CartHarness />,
      { includeAuth: true, includeCart: true }
    );

    // Initial check
    expect(screen.getByText(/sushi roll/i)).toBeInTheDocument();

    const deleteButton = screen.getByLabelText(/remove sushi roll from cart/i);
    await user.click(deleteButton);

    expect(screen.queryByText(/sushi roll/i)).not.toBeInTheDocument();
    expect(screen.getByText(/your cart is empty/i)).toBeInTheDocument();
  });

  test("explains an order the database refuses", async () => {
    const user = userEvent.setup();
    vi.mocked(onAuthStateChanged).mockImplementation((_auth, next: NextOrObserver<User>) => {
      if (typeof next === "function") next({ uid: "test-user" } as User);
      return () => {};
    });
    vi.mocked(addDoc).mockRejectedValue(
      new FirestoreError("permission-denied", "Missing or insufficient permissions.")
    );

    render(<CartHarness />, { includeAuth: true, includeCart: true });
    await user.click(screen.getByRole("button", { name: /submit order/i }));

    expect(await screen.findByText(/the menu may have changed/i)).toBeInTheDocument();
    expect(screen.queryByText(/insufficient permissions/i)).not.toBeInTheDocument();
  });

  test("doesn't submit an order with too many different items", async () => {
    const user = userEvent.setup();
    const submitted = vi.mocked(addDoc).mockClear();
    const items = Array.from({ length: MAX_ORDER_ITEMS + 1 }, (_, n) => ({
      ...item,
      id: `item-${String(n)}`,
    }));

    render(<CartHarness items={items} />, { includeAuth: true, includeCart: true });
    await user.click(screen.getByRole("button", { name: /submit order/i }));

    expect(await screen.findByText(/up to 10 different items/i)).toBeInTheDocument();
    expect(submitted).not.toHaveBeenCalled();
  });
});
