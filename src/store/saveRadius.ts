import { userService } from "@/services";
import { captureException } from "@/lib/monitoring";
import { markRadiusSaved } from "@/lib/viewerRadius";

/** Writes the chosen radius to the account. A failure leaves it unsaved, so the next profile load sends it again. */
export async function saveRadiusToAccount(km: number): Promise<void> {
  try {
    await userService.update({ notificationRadiusKm: km });
    markRadiusSaved(km);
  } catch (error) {
    // Being offline is ordinary; anything else is worth seeing.
    if (typeof navigator === "undefined" || navigator.onLine) captureException(error, "MANUAL", { area: "radius-sync" });
  }
}
