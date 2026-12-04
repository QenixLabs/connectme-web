import { describe, expect, it } from "vitest";
import { getProfileExtractionErrorMessage } from "./profile-extraction";

describe("getProfileExtractionErrorMessage", () => {
  it("explains unsupported professions in user-facing language", () => {
    expect(
      getProfileExtractionErrorMessage({
        response: {
          data: {
            message: "profile.professions must be an array of supported profession labels",
          },
        },
      }),
    ).toContain("profession in an unsupported format");
  });

  it("explains other API failures and preserves edit-safety information", () => {
    expect(getProfileExtractionErrorMessage(new Error("Service unavailable"))).toContain(
      "Service unavailable",
    );
    expect(getProfileExtractionErrorMessage(null)).toContain(
      "Your existing edits and uploaded media were preserved",
    );
  });
});
