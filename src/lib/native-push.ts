import { pushNotificationsApi } from "@/lib/api/push-notifications";

const PUSH_TOKEN_KEY = "morporfiil-push-token";

export async function registerNativePushDevice(token: string): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("Native push registration is only available in a browser");
  }

  const previousToken = window.localStorage.getItem(PUSH_TOKEN_KEY);

  if (previousToken && previousToken !== token) {
    await pushNotificationsApi.unregisterDevice(previousToken);
  }

  await pushNotificationsApi.registerDevice(token);
  window.localStorage.setItem(PUSH_TOKEN_KEY, token);
}

export async function unregisterNativePushDevice(): Promise<void> {
  if (typeof window === "undefined") return;
  const token = window.localStorage.getItem(PUSH_TOKEN_KEY);
  if (!token) return;

  await pushNotificationsApi.unregisterDevice(token);
  window.localStorage.removeItem(PUSH_TOKEN_KEY);
}
