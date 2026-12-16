"use client";

import { useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { Network } from "@capacitor/network";
import type { PluginListenerHandle } from "@capacitor/core";
import { usePathname, useRouter } from "next/navigation";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";
import { authApi } from "@/lib/api";
import { getAuthenticatedRedirectPath } from "@/lib/auth-navigation";
import {
  setGoogleMobilePendingSignupToken,
  takeGoogleMobileCodeVerifier,
} from "@/lib/mobile-google-auth";
import { useAuthStore } from "@/providers/auth-store-provider";
import { authStore } from "@/stores/auth-store";

function logNativeError(action: string, error: unknown) {
  console.error(
    `${action}:`,
    error instanceof Error ? error.message : "unknown error",
  );
}

export function NativeAppExperience() {
  const router = useRouter();
  const pathname = usePathname();
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const redirectedFromHome = useRef(false);

  useEffect(() => {
    if (
      redirectedFromHome.current ||
      !Capacitor.isNativePlatform() ||
      pathname !== "/" ||
      !hasHydrated ||
      !isAuthenticated ||
      !user
    ) {
      return;
    }

    redirectedFromHome.current = true;
    router.replace(getAuthenticatedRedirectPath(user));
  }, [hasHydrated, isAuthenticated, pathname, router, user]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
      return;
    }

    let disposed = false;
    let backButtonListener: PluginListenerHandle | undefined;
    let appUrlOpenListener: PluginListenerHandle | undefined;
    const handledGoogleUrls = new Set<string>();

    const handleGoogleCallback = async (rawUrl: string) => {
      let callbackUrl: URL;
      try {
        callbackUrl = new URL(rawUrl);
      } catch {
        return;
      }
      if (
        callbackUrl.protocol !== "morporfiil:" ||
        callbackUrl.hostname !== "auth" ||
        callbackUrl.pathname !== "/google" ||
        handledGoogleUrls.has(callbackUrl.href)
      ) {
        return;
      }
      handledGoogleUrls.add(callbackUrl.href);
      void Browser.close().catch((error: unknown) => {
        logNativeError("Could not close the Google sign-in browser", error);
      });

      const callbackError = callbackUrl.searchParams.get("error");
      if (callbackError) {
        takeGoogleMobileCodeVerifier();
        const safeError = /^[A-Z0-9_.-]{1,64}$/.test(callbackError)
          ? callbackError
          : "GOOGLE_TOKEN_EXCHANGE_FAILED";
        router.replace(`/auth?mode=signin&google_error=${encodeURIComponent(safeError)}`);
        return;
      }

      const code = callbackUrl.searchParams.get("code");
      const verifier = takeGoogleMobileCodeVerifier();
      if (!code || !verifier) {
        router.replace("/auth?mode=signin&google_error=GOOGLE_STATE_EXPIRED");
        return;
      }

      try {
        const result = await authApi.exchangeMobileGoogleCode(code, verifier);
        if ("pending_signup_token" in result) {
          setGoogleMobilePendingSignupToken(result.pending_signup_token);
          const role = result.role ? `&role=${encodeURIComponent(result.role)}` : "";
          router.replace(`/auth?mode=signup&google_signup=1${role}`);
          return;
        }

        authStore.getState().setAccessToken(result.access_token);
        await authStore.getState().fetchUser();
        if (!authStore.getState().isAuthenticated) {
          throw new Error("The app could not restore the Google sign-in session.");
        }
        router.replace("/auth/callback/google");
      } catch (error: unknown) {
        logNativeError("Google sign-in callback failed", error);
        router.replace("/auth?mode=signin&google_error=GOOGLE_TOKEN_EXCHANGE_FAILED");
      }
    };

    void App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void App.exitApp().catch((error: unknown) => {
          logNativeError("Could not exit the app", error);
        });
      }
    })
      .then((listener) => {
        if (disposed) {
          void listener.remove().catch((error: unknown) => {
            logNativeError("Could not remove the Android back-button listener", error);
          });
          return;
        }
        backButtonListener = listener;
      })
      .catch((error: unknown) => {
        logNativeError("Could not register the Android back-button listener", error);
      });

    void App.addListener("appUrlOpen", ({ url }) => {
      void handleGoogleCallback(url);
    })
      .then((listener) => {
        if (disposed) {
          void listener.remove().catch((error: unknown) => {
            logNativeError("Could not remove the Android app-link listener", error);
          });
          return;
        }
        appUrlOpenListener = listener;
      })
      .catch((error: unknown) => {
        logNativeError("Could not register the Android app-link listener", error);
      });

    void App.getLaunchUrl()
      .then((launchUrl) => {
        if (!disposed && launchUrl?.url) {
          void handleGoogleCallback(launchUrl.url);
        }
      })
      .catch((error: unknown) => {
        logNativeError("Could not read the Android launch URL", error);
      });

    const handleExternalLink = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>('a[target="_blank"]');
      if (!anchor || anchor.hasAttribute("download")) return;

      const url = new URL(anchor.href);
      if (
        (url.protocol !== "https:" && url.protocol !== "http:") ||
        url.origin === window.location.origin ||
        url.hostname.toLowerCase() === "accounts.google.com"
      ) {
        return;
      }

      event.preventDefault();
      void Browser.open({ url: url.href, toolbarColor: "#1A5BDB" }).catch(
        (error: unknown) => {
          logNativeError("Could not open the external link", error);
          toast.error("Couldn't open that link. Please try again.");
        },
      );
    };

    document.addEventListener("click", handleExternalLink, true);

    return () => {
      disposed = true;
      document.removeEventListener("click", handleExternalLink, true);
      if (backButtonListener) {
        void backButtonListener.remove().catch((error: unknown) => {
          logNativeError("Could not remove the Android back-button listener", error);
        });
      }
      if (appUrlOpenListener) {
        void appUrlOpenListener.remove().catch((error: unknown) => {
          logNativeError("Could not remove the Android app-link listener", error);
        });
      }
    };
  }, [router]);

  return null;
}

export function NetworkStatusBanner() {
  const [isOnline, setIsOnline] = useState(true);
  const previousStatus = useRef<boolean | null>(null);

  useEffect(() => {
    let disposed = false;
    let networkListener: PluginListenerHandle | undefined;

    const updateStatus = (connected: boolean) => {
      if (previousStatus.current === false && connected) {
        toast.success("Connection restored.");
      }
      previousStatus.current = connected;
      setIsOnline(connected);
    };

    if (Capacitor.isNativePlatform()) {
      void Network.addListener("networkStatusChange", ({ connected }) => {
        updateStatus(connected);
      })
        .then((listener) => {
          if (disposed) {
            void listener.remove().catch((error: unknown) => {
              logNativeError("Could not remove the network listener", error);
            });
            return;
          }
          networkListener = listener;
        })
        .catch((error: unknown) => {
          logNativeError("Could not register the network listener", error);
        });

      void Network.getStatus()
        .then(({ connected }) => {
          if (!disposed) updateStatus(connected);
        })
        .catch((error: unknown) => {
          logNativeError("Could not read the network status", error);
        });
    } else {
      const updateFromBrowser = () => updateStatus(navigator.onLine);
      updateFromBrowser();
      window.addEventListener("online", updateFromBrowser);
      window.addEventListener("offline", updateFromBrowser);

      return () => {
        disposed = true;
        window.removeEventListener("online", updateFromBrowser);
        window.removeEventListener("offline", updateFromBrowser);
      };
    }

    return () => {
      disposed = true;
      if (networkListener) {
        void networkListener.remove().catch((error: unknown) => {
          logNativeError("Could not remove the network listener", error);
        });
      }
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      className="sticky top-0 z-[70] flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100"
      role="status"
      aria-live="polite"
    >
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      <span>You&apos;re offline. Some features won&apos;t load until you reconnect.</span>
    </div>
  );
}
