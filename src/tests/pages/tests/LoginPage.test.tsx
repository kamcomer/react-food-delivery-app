import userEvent from "@testing-library/user-event";
import { FirebaseError } from "firebase/app";
import { signInWithPopup } from "firebase/auth";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { vi } from "vitest";

import LoginPage from "../../../pages/LoginPage";
import { render, screen, waitFor } from "../../test-utils";

const mockNavigate = vi.fn();
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("firebase/auth", async () => {
  const actual = await vi.importActual<typeof import("firebase/auth")>("firebase/auth");
  return {
    ...actual,
    signInWithEmailAndPassword: vi.fn().mockResolvedValue({ user: { email: "user@test.com" } }),
    createUserWithEmailAndPassword: vi.fn().mockResolvedValue({ user: { email: "user@test.com" } }),
    signInWithPopup: vi.fn(),
    onAuthStateChanged: vi.fn((_auth, callback) => {
      callback(null);
      return vi.fn();
    }),
  };
});

const renderLoginPage = () => {
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate replace to="/Login" />} />
        <Route path="/Login" element={<LoginPage />} />
      </Routes>
    </BrowserRouter>,
    { includeAuth: true }
  );
};

test("Verify: Login Page Component Default State", () => {
  renderLoginPage();
  expect(screen.getByRole("textbox", { name: /email address/i }));
  expect(screen.getByLabelText(/^password/i));
  expect(screen.getByRole("button", { name: /login/i }));
  expect(screen.getByRole("button", { name: /sign up/i }));
});

test("Verify: Switch From Login to Sign Up Functionality", async () => {
  renderLoginPage();
  const user = userEvent.setup();

  expect(screen.getByRole("textbox", { name: /email address/i }));
  expect(screen.getByLabelText(/^password/i));
  expect(screen.getByRole("button", { name: /login/i }));
  expect(screen.getByRole("button", { name: /sign up/i }));

  await user.click(screen.getByText(/sign up/i));
  
  await screen.findByRole("button", { name: /sign in/i });

  expect(screen.getByRole("textbox", { name: /email address/i }));
  expect(screen.getByLabelText(/^password/i));
  expect(screen.getByPlaceholderText(/confirm password/i));
  expect(screen.getByRole("button", { name: /sign in/i }));

  expect(
    screen.queryByRole("button", { name: /sign up/i })
  ).not.toBeInTheDocument();
});

test("Submits login form and navigates on success", async () => {
  const user = userEvent.setup();

  renderLoginPage();

  await user.type(screen.getByLabelText(/email address/i), "user@test.com");
  await user.type(screen.getByLabelText(/^password/i), "Passw0rd!");
  await user.click(screen.getByRole("button", { name: /login/i }));

  await waitFor(() => {
    expect(mockNavigate).toHaveBeenCalledWith("/index");
  });
});

test("Creates an account with Google from the sign-up form", async () => {
  vi.mocked(signInWithPopup).mockResolvedValue({} as never);
  mockNavigate.mockClear();
  const user = userEvent.setup();
  renderLoginPage();

  await user.click(screen.getByRole("button", { name: /sign up/i }));
  await user.click(screen.getByRole("button", { name: /^(public)?\s*create account with google/i }));

  expect(signInWithPopup).toHaveBeenCalled();
  await waitFor(() => {
    expect(mockNavigate).toHaveBeenCalledWith("/index");
  });
});

test("Shows a friendly message when Google sign-in fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.mocked(signInWithPopup).mockRejectedValue(
    new FirebaseError("auth/operation-not-allowed", "Firebase: Error")
  );
  const user = userEvent.setup();
  renderLoginPage();

  await user.click(screen.getByRole("button", { name: /with google/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(/isn't available right now/i);
});

test("Shows no error when the Google window is closed", async () => {
  vi.mocked(signInWithPopup).mockRejectedValue(
    new FirebaseError("auth/popup-closed-by-user", "closed")
  );
  const user = userEvent.setup();
  renderLoginPage();

  const button = screen.getByRole("button", { name: /with google/i });
  await user.click(button);

  await waitFor(() => { expect(button).toBeEnabled(); });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
