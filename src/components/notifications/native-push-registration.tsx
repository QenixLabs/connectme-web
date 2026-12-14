"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { toast } from "sonner";
import { pushNotificationsApi } from "@/lib/api/push-notifications";
import { registerNativePushDevice } from "@/lib/native-push";
import { useAuthStore } from "@/providers/auth-store-provider";

function safeInternalPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return null;
  }

  const target = new URL(value, window.location.origin);
  if (target.origin !== window.location.origin) return null;
  return `${target.pathname}${target.search}${target.hash}`;
}

export function NativePushRegistration() {
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.user?.role);

  useEffect(() => {
    if (
      !hasHydrated ||
      !isAuthenticated ||
      !Capacitor.isNativePlatform() ||
      Capacitor.getPlatform() !== "android"
    ) {
      return;
    }

    let disposed = false;
    const listeners: PluginListenerHandle[] = [];

    const setup = async () => {
      const { enabled } = await pushNotificationsApi.getStatus();
      if (!enabled || disposed) return;

      await PushNotifications.createChannel({
        id: "morporfiil_default",
        name: "Morporfiil",
        description: "Account activity and updates",
        importance: 4,
      });

      const registrationListener = await PushNotifications.addListener(
        "registration",
        ({ value }) => {
          void registerNativePushDevice(value).catch((error: unknown) => {
            console.error(
              "Could not register this device for push notifications:",
              error instanceof Error ? error.message : "unknown error",
            );
            toast.error("Couldn't enable push notifications. Try again later.");
          });
        },
      );
      if (disposed) {
        await registrationListener.remove();
        return;
      }
      listeners.push(registrationListener);

      const errorListener = await PushNotifications.addListener(
        "registrationError",
        ({ error }) => {
          console.error("Native push registration failed:", error);
          toast.error("Couldn't enable push notifications. Try again later.");
        },
      );
      if (disposed) {
        await errorListener.remove();
        return;
      }
      listeners.push(errorListener);

      const actionListener = await PushNotifications.addListener(
        "pushNotificationActionPerformed",
        ({ notification }) => {
          const href =
            safeInternalPath(notification.data?.href) ??
            (role === "admin" ? "/admin/notifications" : `/${role ?? "talent"}/notifications`);
          window.location.assign(href);
        },
      );
      if (disposed) {
        await actionListener.remove();
        return;
      }
      listeners.push(actionListener);

      const currentPermission = await PushNotifications.checkPermissions();
      if (currentPermission.receive === "denied") return;

      const permission =
        currentPermission.receive === "granted"
          ? currentPermission
          : await PushNotifications.requestPermissions();
      if (permission.receive === "granted" && !disposed) {
        await PushNotifications.register();
      }
    };

    void setup().catch((error: unknown) => {
      console.error(
        "Could not initialize native push notifications:",
        error instanceof Error ? error.message : "unknown error",
      );
    });

    return () => {
      disposed = true;
      for (const listener of listeners) {
        void listener.remove().catch((error: unknown) => {
          console.error(
            "Could not remove native push listener:",
            error instanceof Error ? error.message : "unknown error",
          );
        });
      }
    };
  }, [hasHydrated, isAuthenticated, role]);

  return null;
}
