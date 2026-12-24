import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { BrowserRouter } from "react-router-dom";
import { vi } from "vitest";

import Layout from "../../../components/layout/Layout";
import HomePage from "../../../pages/HomePage";
import { render, screen } from "../../test-utils";

vi.mock("../../../services/menuService", () => ({
  fetchMenuFromFirestore: () => Promise.resolve([
    { id: "s1", name: "Dragon Roll", price: 16.99, description: "Eel and avocado", category: "sushi" }
  ]),
}));

beforeAll(() => {
  const modal = document.createElement('div');
  modal.setAttribute('id', 'modal');
  document.body.appendChild(modal);
});

afterAll(() => {
  const modal = document.getElementById("modal");
  if (modal?.parentNode) {
    modal.parentNode.removeChild(modal);
  }
});

beforeEach(() => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BrowserRouter>
        <Layout isLoggedIn={false}>
          <HomePage />
        </Layout>
      </BrowserRouter>
    </QueryClientProvider>,
    { includeAuth: true }
  );
});

test("Verify: Home Page Default State", async () => {
  const user = userEvent.setup();

  expect(
    screen.getByRole("heading", { name: /welcome to chrono delivery/i })
  ).toBeDefined();
  expect(screen.getByRole("img", { name: /drone/i })).toBeDefined();

  expect(await screen.findByRole("heading", { name: "Dragon Roll" })).toBeDefined();
  // One button on the menu item, and one that adds everything selected
  expect(screen.getAllByRole("button", { name: /add to cart/i })).toHaveLength(2);
  expect(screen.getByRole("button", { name: /clear/i })).toBeDefined();
  expect(screen.getByRole("heading", { name: /delicious menu/i })).toBeDefined();

  expect(
    screen.getByRole("heading", { name: /find us in austin, tx/i })
  ).toBeDefined();

  expect(screen.queryByRole("heading", { name: /cart is empty/i })).toBeNull();

  await user.click(screen.getByRole("button", { name: /view shopping cart/i }));
  expect(await screen.findByRole("heading", { name: /cart is empty/i })).toBeDefined();
});
