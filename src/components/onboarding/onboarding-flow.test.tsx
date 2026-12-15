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
});
