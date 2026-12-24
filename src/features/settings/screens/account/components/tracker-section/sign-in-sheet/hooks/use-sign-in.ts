import { useEffect, useRef, useState } from "react";
import { cancelSignIn, signIn } from "@/features/trackers/state/sign-in";
import type { Tracker } from "@/features/trackers/tracker";
import { signInError } from "@/features/trackers/utils/sign-in-error";
import { announce } from "@/utils/announce";
import { failed, succeeded } from "@/utils/haptics";

/** The form's text lives only here: it goes when the sheet closes. */
export function useSignIn({ id, name }: Tracker, onDone: () => void) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const canSubmit = !busy && !!username.trim() && !!password;

  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      cancelSignIn(id);
    };
  }, [id]);

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(undefined);
    try {
      await signIn(id, username.trim(), password);
      succeeded();
      onDone();
    } catch (cause) {
      if (closed.current) return;
      const text = signInError(name, cause);
      failed();
      setError(text);
      announce(text);
    } finally {
      setBusy(false);
    }
  };

  return { setUsername, setPassword, busy, error, canSubmit, submit };
}
