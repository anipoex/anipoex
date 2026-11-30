import { router } from "expo-router";
import { toast } from "@/components/ui/toast";

/** Answers the tap that starts a scan: its notification is off screen. */
export function announceScan(label: string) {
  toast.info(label, {
    action: {
      label: "Activity",
      onAction: () => router.push("/settings/activity?filter=scans"),
    },
  });
}
