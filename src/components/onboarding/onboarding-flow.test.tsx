// @vitest-environment jsdom

import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoleScreen } from "@/components/onboarding/onboarding-flow";

const mocks = vi.hoisted(() => ({
  isNative: true,
  completeGoogleSignup: vi.fn(),
  getPendingSignupToken: vi.fn(() => null),
  clearPendingSignupToken: vi.fn(),
  setAccessToken: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => mocks.isNative },
}));

vi.mock("@/lib/api", () => ({
  authApi: { completeGoogleSignup: mocks.completeGoogleSignup },
}));

vi.mock("@/lib/mobile-google-auth", () => ({
  clearGoogleMobilePendingSignupToken: mocks.clearPendingSignupToken,
  getGoogleMobilePendingSignupToken: mocks.getPendingSignupToken,
}));

vi.mock("@/stores/auth-store", () => ({
  authStore: { getState: () => ({ setAccessToken: mocks.setAccessToken }) },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));

describe("RoleScreen Google signup", () => {
  afterEach(() => {
    cleanup();
    mocks.isNative = true;
    vi.clearAllMocks();
  });

  it("shows the callback role without asking the user to choose it again", () => {
    const { container, getByText, queryByText } = render(
      <RoleScreen googleSignup initialRole="recruiter" />,
    );

    expect(getByText("Selected role")).toBeTruthy();
    expect(getByText("Recruiter")).toBeTruthy();
    expect(queryByText("I’m a Recruiter")).toBeNull();
    expect(container.querySelectorAll("button.role-card")).toHaveLength(0);
  });

  it("places the home link in the center column of the role header", () => {
    const { container } = render(
      <RoleScreen googleSignup initialRole="recruiter" />,
    );
    const header = container.querySelector("header.role-header");

    expect(header).not.toBeNull();
    if (!header) return;
    expect(header.children).toHaveLength(3);
    expect(header.children[0].getAttribute("aria-hidden")).toBe("true");
    expect(header.children[1].getAttribute("aria-label")).toBe("Morporfiil home");
    expect(header.children[2].getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps role selection available when Google signup has no callback role", () => {
    const { container } = render(<RoleScreen googleSignup />);

    expect(container.querySelectorAll("button.role-card")).toHaveLength(3);
  });

  it("asks native users to restart when the pending Google session is missing", async () => {
    const { getByRole, getByText } = render(
      <RoleScreen googleSignup initialRole="talent" />,
    );

    fireEvent.click(getByRole("checkbox"));
    fireEvent.click(getByText("Continue as Talent"));

    await waitFor(() => {
      expect(getByRole("alert").textContent).toContain(
        "Please start Google sign-in again.",
      );
    });
    expect(mocks.completeGoogleSignup).not.toHaveBeenCalled();
  });
});
