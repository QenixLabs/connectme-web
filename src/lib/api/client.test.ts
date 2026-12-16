// @vitest-environment jsdom

import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
} from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import { tokenStorage } from "@/lib/token-storage";

const originalAdapter = apiClient.defaults.adapter;

beforeEach(() => {
  localStorage.setItem(
    "auth-storage",
    JSON.stringify({ state: { isAuthenticated: true }, version: 1 }),
  );
  document.cookie = "auth_session=1; path=/";
  tokenStorage.setToken("access-token");
});

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  tokenStorage.setToken(null);
  localStorage.removeItem("auth-storage");
  document.cookie =
    "auth_session=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/";
  vi.restoreAllMocks();
});

describe("apiClient session refresh", () => {
  it("does not refresh or redirect for a failed public mobile Google exchange", async () => {
    const requestedUrls: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      requestedUrls.push(config.url || "");
      const response: AxiosResponse = {
        config,
        data: { message: "Invalid Google exchange code" },
        headers: new AxiosHeaders(),
        status: 401,
        statusText: "Unauthorized",
      };
      throw new AxiosError(
        "Request failed with status code 401",
        "ERR_BAD_REQUEST",
        config,
        undefined,
        response,
      );
    };

    await expect(
      apiClient.post("/auth/mobile/google/exchange", {
        code: "a".repeat(64),
        code_verifier: "v".repeat(43),
      }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(requestedUrls).toEqual(["/auth/mobile/google/exchange"]);
  });

  it("preserves saved auth when refresh fails temporarily", async () => {
    const adapter: AxiosAdapter = (config) => {
      const status = config.url === "/auth/refresh" ? 503 : 401;
      const response: AxiosResponse = {
        config,
        data: { message: "Temporary service failure" },
        headers: new AxiosHeaders(),
        status,
        statusText: status === 401 ? "Unauthorized" : "Service Unavailable",
      };

      return Promise.reject(
        new AxiosError(
          `Request failed with status code ${status}`,
          status === 401 ? "ERR_BAD_REQUEST" : "ERR_BAD_RESPONSE",
          config,
          undefined,
          response,
        ),
      );
    };
    apiClient.defaults.adapter = adapter;
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(apiClient.get("/private")).rejects.toMatchObject({
      response: { status: 503 },
    });

    expect(localStorage.getItem("auth-storage")).not.toBeNull();
    expect(document.cookie).toContain("auth_session=1");
    expect(tokenStorage.getToken()).toBe("access-token");
  });
});
