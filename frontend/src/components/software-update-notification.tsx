"use client";

import {
  isUpdateReminderPostponed,
} from "./software-update-reminder";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";

const CHECK_INTERVAL = 30 * 60 * 1000;
const STATUS_INTERVAL = 5000;

export default function SoftwareUpdateNotification({
  onViewUpdate,
}: {
  onViewUpdate: () => void;
}) {
  const [state, setState] = useState<AppUpdateState | null>(null);

  useEffect(() => {
    const api = window.desktop?.updates;

    if (!api) return;

    let disposed = false;
    let checking = false;
    let polling = false;

    async function check() {
      if (disposed || checking || !api) return;

      checking = true;

      try {
        const current = await api.status();

        if (disposed) return;

        if (
          current.status === "idle" ||
          current.status === "not-available" ||
          current.status === "error"
        ) {
          await api.check();
        }

        if (!disposed) {
          const latest = await api.status();

          if (!disposed) setState(latest);
        }
      } catch (error) {
        if (!disposed) {
          console.warn("Background update check failed:", error);
        }
      } finally {
        checking = false;
      }
    }

    async function poll() {
      if (disposed || polling || !api) return;

      polling = true;

      try {
        const latest = await api.status();

        if (!disposed) setState(latest);
      } catch {
        // Update monitoring must not interrupt POS operations.
      } finally {
        polling = false;
      }
    }

    void check();

    const checkTimer = window.setInterval(
      () => void check(),
      CHECK_INTERVAL
    );

    const statusTimer = window.setInterval(
      () => void poll(),
      STATUS_INTERVAL
    );

    return () => {
      disposed = true;
      window.clearInterval(checkTimer);
      window.clearInterval(statusTimer);
    };
  }, []);

  if (
    !state?.latestVersion ||
    (
      state.status === "available" &&
      isUpdateReminderPostponed(state.latestVersion)
    ) ||
    (
      state.status !== "available" &&
      state.status !== "downloaded"
    )
  ) {
    return null;
  }

  const message =
    state.status === "downloaded"
      ? `Version ${state.latestVersion} is ready to install`
      : `New software update: ${state.latestVersion}`;

  return (
    <button
      type="button"
      onClick={onViewUpdate}
      title={message}
      aria-label={message}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        width: 38,
        height: 38,
        borderRadius: 10,
        border: "1px solid #bfdbfe",
        background: "#eff6ff",
        color: "#2563eb",
        cursor: "pointer",
      }}
    >
      <BellRing size={19} />
      <span
        className="notification-dot"
        aria-hidden="true"
      />
    </button>
  );
}