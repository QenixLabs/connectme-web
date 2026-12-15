// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoleScreen } from "@/components/onboarding/onboarding-flow";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));

describe("RoleScreen Google signup", () => {
  afterEach(() => cleanup());

  it("shows the callback role without asking the user to choose it again", () => {
    const { container, getByText, queryByText } = render(
      <RoleScreen googleSignup initialRole="recruiter" />,
    );

    expect(getByText("Selected role")).toBeTruthy();
    expect(getByText("Recruiter")).toBeTruthy();
    expect(queryByText("I’m a Recruiter")).toBeNull();
    expect(container.querySelectorAll("button.role-card")).toHaveLength(0);
  });

  it("keeps role selection available when Google signup has no callback role", () => {
    const { container } = render(<RoleScreen googleSignup />);

    expect(container.querySelectorAll("button.role-card")).toHaveLength(3);
  });
});
