// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PermissionSelector } from "./permission-selector";

vi.mock("@/components/ui/checkbox", () => ({
  Checkbox: ({
    checked,
    onCheckedChange,
    ...props
  }: {
    checked: boolean;
    onCheckedChange: () => void;
    id: string;
  }) => (
    <input
      {...props}
      type="checkbox"
      checked={checked}
      onChange={onCheckedChange}
    />
  ),
}));

describe("PermissionSelector", () => {
  afterEach(cleanup);

  it("only lists permissions for the selected role and retains hidden permissions", () => {
    const onChange = vi.fn();
    render(
      <PermissionSelector
        role="talent"
        value={["campaign-creation"]}
        onChange={onChange}
      />,
    );

    expect(screen.getByText("Talent permissions")).toBeTruthy();
    expect(screen.queryByLabelText("Campaign creation")).toBeNull();
    fireEvent.click(screen.getByLabelText("Portfolio media upload"));
    expect(onChange).toHaveBeenCalledWith([
      "campaign-creation",
      "portfolio-media-upload",
    ]);
  });

  it("shows a clear empty state when a role has no configured permissions", () => {
    render(<PermissionSelector role="provider" value={[]} onChange={vi.fn()} />);

    expect(screen.getByText("No provider-specific feature permissions are configured yet.")).toBeTruthy();
    expect(screen.queryByLabelText("Campaign creation")).toBeNull();
    expect(screen.queryByLabelText("Portfolio media upload")).toBeNull();
  });

  it("shows all configured permissions for shared plans", () => {
    render(<PermissionSelector role="both" value={[]} onChange={vi.fn()} />);

    expect(screen.getByLabelText("Campaign creation")).toBeTruthy();
    expect(screen.getByLabelText("Portfolio media upload")).toBeTruthy();
  });

  it("creates a permission key from a readable capability name", () => {
    const onChange = vi.fn();
    render(<PermissionSelector role="provider" value={[]} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("New provider capability name"), {
      target: { value: "Priority support!" },
    });
    expect(screen.getByText("priority-support")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(onChange).toHaveBeenCalledWith(["priority-support"]);
  });
});
