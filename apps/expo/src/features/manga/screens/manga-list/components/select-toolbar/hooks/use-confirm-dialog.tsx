import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { Confirm } from "@/features/manga/utils/confirm-deletes";

/** A confirm for the batch actions, as the house dialog; iOS uses an alert. */
export function useConfirmDialog() {
  const [asking, setAsking] = useState<Parameters<Confirm> | null>(null);
  const confirm: Confirm = (dialog, onConfirm) =>
    setAsking([dialog, onConfirm]);
  const dialog = (
    <Dialog
      title={asking?.[0].title ?? ""}
      description={asking?.[0].description}
      confirmLabel={asking?.[0].confirmLabel ?? ""}
      role={asking?.[0].destructive ? "destructive" : undefined}
      onConfirm={() => asking?.[1]()}
      open={!!asking}
      onOpenChange={(open) => !open && setAsking(null)}
      alert
    />
  );
  return { confirm, dialog };
}
