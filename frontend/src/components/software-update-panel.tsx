"use client";

import {
  postponeUpdateReminder,
  clearUpdateReminder,
  isUpdateReminderPostponed,
} from "./software-update-reminder";

import { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  ShieldCheck,
  Download,
  CheckCircle2,
} from "lucide-react";

export default function SoftwareUpdatePanel({
  canInstall,
  onInstall,
}: {
  canInstall: boolean;
  onInstall: (version: string) => Promise<AppUpdateState>;
}) {
  const [state, setState] = useState<AppUpdateState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, refreshReminder] = useState(0);

  const mounted = useRef(false);
  const operation = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    mounted.current = true;

    const api = window.desktop?.updates;
    let cancelled = false;
    let polling = false;

    if (!api) {
      setError("Update service is unavailable.");
      return () => {
        mounted.current = false;
      };
    }

    const service = api;

    async function initialize() {
      operation.current = true;
      setBusy(true);

      try {
        const initial = await service.status();

        if (cancelled) return;

        setState(initial);

        if (
          initial.status === "idle" ||
          initial.status === "not-available" ||
          initial.status === "error"
        ) {
          const result = await service.check();

          if (!cancelled) {
            setState(result);
          }
        }
      } catch {
        if (!cancelled) {
          setError("Unable to initialize update service.");
        }
      } finally {
        if (!cancelled) {
          operation.current = false;
          setBusy(false);
        }
      }
    }

    void initialize();

    const timer = window.setInterval(async () => {
      if (cancelled || polling) return;

      polling = true;
      const requestGeneration = generation.current;

      try {
        const result = await service.status();

        if (
          !cancelled &&
          requestGeneration === generation.current
        ) {
          setState(result);
        }
      } catch {
        // Status polling must not interrupt POS operations.
      } finally {
        polling = false;
      }
    }, 1000);

    return () => {
      cancelled = true;
      mounted.current = false;
      operation.current = false;
      generation.current++;
      window.clearInterval(timer);
    };
  }, []);

  async function runOperation(
    action: () => Promise<AppUpdateState>,
    failureMessage: string
  ) {
    if (operation.current) return;

    operation.current = true;
    const currentGeneration = ++generation.current;

    setBusy(true);
    setError("");

    try {
      const result = await action();

      if (
        mounted.current &&
        generation.current === currentGeneration
      ) {
        generation.current++;
        setState(result);
      }
    } catch {
      if (mounted.current) {
        setError(failureMessage);
      }
    } finally {
      operation.current = false;

      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  async function handleCheck() {
    const api = window.desktop?.updates;

    if (!api || operation.current) return;

    clearUpdateReminder();

    await runOperation(
      () => api.check(),
      "Unable to check for updates. Please try again."
    );
  }

  async function handleDownload() {
    const api = window.desktop?.updates;
    const version = state?.latestVersion;

    if (
      !api ||
      !version ||
      state?.status !== "available" ||
      operation.current
    ) {
      return;
    }

    await runOperation(
      () => api.download(version),
      "Unable to download the update. Please try again."
    );
  }

  async function handleInstall() {
    const version = state?.latestVersion;

    if (
      !canInstall ||
      !version ||
      state?.status !== "downloaded" ||
      operation.current
    ) {
      return;
    }

    await runOperation(
      () => onInstall(version),
      "Unable to install the update. Please complete all active work and try again."
    );
  }

  const installing =
    state?.status === "preparing-installation" ||
    state?.status === "installing";

  const downloading = state?.status === "downloading";
  const verifying = state?.status === "verifying";
  const downloaded = state?.status === "downloaded";

  const available =
    state?.status === "available" &&
    !isUpdateReminderPostponed(state.latestVersion);

  const checkDisabled =
    busy ||
    downloading ||
    verifying ||
    downloaded ||
    installing ||
    state?.status === "checking" ||
    state?.status === "disabled";

  const progress = Math.min(
    100,
    Math.max(0, state?.downloadProgress ?? 0)
  );

  const buttonStyle = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    border: "1px solid #cbd5e1",
    borderRadius: 9,
    background: "#ffffff",
    color: "#334155",
    padding: "10px 14px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
  } as const;

  return (
    <section
      style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: 14,
        padding: 18,
        marginBottom: 20,
        color: "#0f172a",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              background: "#eff6ff",
              color: "#2563eb",
              padding: 12,
              borderRadius: 12,
              display: "flex",
            }}
          >
            <RefreshCw size={22} />
          </div>

          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>
              Software Updates
            </h3>

            <p style={{ margin: "5px 0 0", fontSize: 12, color: "#64748b" }}>
              ON Mobile POS
              {state ? ` - Version ${state.currentVersion}` : ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheck}
          disabled={checkDisabled}
          style={{
            ...buttonStyle,
            opacity: checkDisabled ? 0.6 : 1,
            cursor: checkDisabled ? "not-allowed" : "pointer",
          }}
        >
          <RefreshCw size={15} />
          {state?.status === "checking"
            ? "Checking..."
            : "Check for Updates"}
        </button>
      </div>

      <p
        role="status"
        aria-live="polite"
        style={{
          margin: "14px 0 0",
          fontSize: 12,
          color: error || state?.status === "error"
            ? "#b91c1c"
            : "#64748b",
        }}
      >
        {error || state?.message || "Loading update service..."}
      </p>

      {available && (
        <div
          style={{
            marginTop: 15,
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: 10,
            padding: 15,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Download size={18} color="#2563eb" />

            <strong style={{ fontSize: 14, color: "#1d4ed8" }}>
              New update available - v{state?.latestVersion}
            </strong>
          </div>

          <p style={{ fontSize: 12, color: "#475569", margin: "10px 0" }}>
            This update has passed authenticity verification.
            Downloading will not restart the application.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              onClick={handleDownload}
              disabled={busy}
              style={{
                ...buttonStyle,
                background: "#2563eb",
                borderColor: "#2563eb",
                color: "#ffffff",
                opacity: busy ? 0.6 : 1,
              }}
            >
              <Download size={15} />
              Download Update
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (state?.latestVersion) {
                  postponeUpdateReminder(state.latestVersion);
                  refreshReminder((value) => value + 1);
                }
              }}
              style={buttonStyle}
            >
              Remind Later
            </button>
          </div>
        </div>
      )}

      {(downloading || verifying) && (
        <div
          style={{
            marginTop: 15,
            border: "1px solid #bfdbfe",
            borderRadius: 10,
            background: "#eff6ff",
            padding: 15,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 13,
              fontWeight: 600,
              color: "#1d4ed8",
              marginBottom: 10,
            }}
          >
            <span>
              {verifying
                ? "Verifying installer..."
                : "Downloading update..."}
            </span>

            <span>{progress.toFixed(1)}%</span>
          </div>

          <div
            role="progressbar"
            aria-label="Software update download"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            style={{
              height: 9,
              background: "#dbeafe",
              borderRadius: 10,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${progress}%`,
                background: "#2563eb",
                borderRadius: 10,
                transition: "width 0.3s ease",
              }}
            />
          </div>

          <p style={{ fontSize: 12, color: "#475569", marginBottom: 0 }}>
            You can continue using ON Mobile POS.
          </p>
        </div>
      )}

      {downloaded && (
        <div
          style={{
            marginTop: 15,
            padding: 15,
            borderRadius: 10,
            border: "1px solid #bbf7d0",
            background: "#f0fdf4",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={18} color="#16a34a" />

            <strong style={{ fontSize: 14, color: "#166534" }}>
              Update downloaded and verified
            </strong>
          </div>

          <p style={{ fontSize: 12, color: "#475569", marginBottom: 0 }}>
            Version {state?.latestVersion} is ready.
            Save all work before installing. A verified database and
            product photos backup will be created automatically.
          </p>

          <button
            type="button"
            onClick={handleInstall}
            disabled={busy || !canInstall}
            style={{
              ...buttonStyle,
              marginTop: 14,
              background: "#15803d",
              borderColor: "#15803d",
              color: "#ffffff",
              opacity: busy || !canInstall ? 0.6 : 1,
              cursor: busy || !canInstall
                ? "not-allowed"
                : "pointer",
            }}
          >
            <RefreshCw size={15} />
            {busy ? "Please wait..." : "Install & Restart"}
          </button>
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          marginTop: 14,
          fontSize: 11,
          color: "#64748b",
        }}
      >
        <ShieldCheck size={15} color="#16a34a" />
        Updates will not install automatically.
      </div>
    </section>
  );
}