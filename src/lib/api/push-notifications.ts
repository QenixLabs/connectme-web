import { apiClient } from "./client";

export const pushNotificationsApi = {
  getStatus: async () => {
    const response = await apiClient.get("/notifications/push/status");
    return response.data as { enabled: boolean };
  },

  registerDevice: async (token: string) => {
    await apiClient.post("/notifications/push/devices", { token });
  },

  unregisterDevice: async (token: string) => {
    await apiClient.delete("/notifications/push/devices", { data: { token } });
  },
};
