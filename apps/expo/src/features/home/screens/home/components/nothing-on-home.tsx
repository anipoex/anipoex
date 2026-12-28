import { useRouter } from "expo-router";
import { EmptyState } from "@/components/blocks/empty-state";

/** Home with every section turned off. */
export function NothingOnHome() {
  const router = useRouter();
  return (
    <EmptyState
      title="Nothing on Home"
      description="Turn on some sections."
      actions={[
        {
          label: "Customize home",
          onPress: () => router.push("/settings/layout"),
        },
      ]}
    />
  );
}
