"use client";

import { FC, useCallback, useEffect, useRef, useState } from "react";
import {
  CameraIcon,
  CameraOffIcon,
  CheckCircle2Icon,
  InfoIcon,
  XCircleIcon,
} from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";

type Session = {
  invitation: { id: number; title: string; slug: string };
  guests: { total: number; checkedIn: number };
};

type ScannedGuest = {
  id: number;
  name: string;
  salutation: string | null;
  group: string | null;
  seats: number;
  rsvpStatus: string;
  checkedInAt: string | null;
  checkedInCount: number | null;
};

type Result =
  | { kind: "ok"; guest: ScannedGuest; repeat: boolean }
  | { kind: "unknown" }
  | { kind: "error"; message: string };

/**
 * QR check-in at the door.
 *
 * ## Manual entry is not a fallback, it is the contract
 *
 * `BarcodeDetector` is only available in some browsers, cameras need HTTPS and a
 * permission prompt, and venues are dark. A door that stops working because a
 * permission dialog was dismissed is worse than no door. So the code box is
 * always present and always focused, the camera is opt-in, and every scan path
 * ends in the same submit — which is also what makes this testable without faking
 * a camera device.
 *
 * ## Repeat scans are a normal outcome
 *
 * Two ushers, a hesitant guest, a phone that did not obviously succeed: scanning
 * the same QR twice is expected. The endpoint is idempotent and returns the
 * original arrival time, and this surface renders that as information ("already
 * arrived at 19:12"), never as an error — because a red screen at a door makes an
 * usher turn a guest away.
 */
export const CheckinScanner: FC<{ code: string }> = ({ code }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const entryBox = useRef<HTMLInputElement>(null);
  // Debounces the camera: a QR stays in frame for many animation frames, and
  // without this one guest would be submitted a dozen times a second.
  const lastScan = useRef<{ value: string; at: number } | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch(`/api/invitations/checkin/${encodeURIComponent(code)}`);
      if (!res.ok) {
        setSession(null);
        return;
      }
      setSession((await res.json()) as Session);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const submit = useCallback(
    async (raw: string) => {
      const guestCode = extractCode(raw);
      if (!guestCode || busy) return;

      setBusy(true);
      try {
        const res = await fetch(
          `/api/invitations/checkin/${encodeURIComponent(code)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ guestCode }),
          },
        );

        if (res.status === 404) {
          setResult({ kind: "unknown" });
          return;
        }
        if (!res.ok) {
          setResult({
            kind: "error",
            message:
              res.status === 429
                ? "Too many scans at once. Try again in a moment."
                : "Could not record that. Try again.",
          });
          return;
        }

        const body = (await res.json()) as {
          alreadyCheckedIn: boolean;
          guest: ScannedGuest;
        };

        setResult({ kind: "ok", guest: body.guest, repeat: body.alreadyCheckedIn });
        setEntry("");
        void loadSession();
      } catch {
        setResult({ kind: "error", message: "No connection. Try again." });
      } finally {
        setBusy(false);
        entryBox.current?.focus();
      }
    },
    [busy, code, loadSession],
  );

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setCameraOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);

    const Detector = (
      window as unknown as { BarcodeDetector?: new (o: unknown) => unknown }
    ).BarcodeDetector;

    if (!Detector) {
      setCameraError(
        "This browser cannot scan QR codes. Type the guest code below instead.",
      );
      return;
    }

    try {
      const media = await navigator.mediaDevices.getUserMedia({
        // `environment` is the rear camera, which is the one pointed at a guest.
        video: { facingMode: "environment" },
      });
      stream.current = media;
      if (video.current) {
        video.current.srcObject = media;
        await video.current.play();
      }
      setCameraOn(true);
    } catch {
      setCameraError(
        "No camera access. Allow it in your browser, or type the code below.",
      );
    }
  }, []);

  // Detection loop, torn down with the camera. Kept in an effect rather than a
  // `setInterval` inside `startCamera` so a re-render cannot leave one running.
  useEffect(() => {
    if (!cameraOn) return;

    const Detector = (
      window as unknown as {
        BarcodeDetector?: new (o: unknown) => {
          detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;
    if (!Detector) return;

    const detector = new Detector({ formats: ["qr_code"] });
    let cancelled = false;

    const tick = async () => {
      if (cancelled || !video.current || video.current.readyState < 2) return;
      try {
        const found = await detector.detect(video.current);
        const value = found[0]?.rawValue;
        if (!value) return;

        const now = Date.now();
        // Same code within three seconds is the QR still being held up, not a
        // second guest.
        if (lastScan.current?.value === value && now - lastScan.current.at < 3000) {
          return;
        }
        lastScan.current = { value, at: now };
        void submit(value);
      } catch {
        // A dropped frame is not worth reporting; the next tick retries.
      }
    };

    const timer = window.setInterval(tick, 350);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [cameraOn, submit]);

  useEffect(() => stopCamera, [stopCamera]);

  if (loading) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md flex-col gap-4 p-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }

  if (!session) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <XCircleIcon className="size-10 text-muted-foreground" />
        <h1 className="text-lg font-semibold">This check-in link is not valid</h1>
        <p className="text-sm text-muted-foreground">
          It may have been replaced. Ask the host for the current link.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-4 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">{session.invitation.title}</h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          {session.guests.checkedIn} of {session.guests.total} arrived
        </p>
      </header>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Scan</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div
            className={cn(
              "relative overflow-hidden rounded-lg bg-muted",
              cameraOn ? "aspect-square" : "hidden",
            )}
          >
            <video
              ref={video}
              playsInline
              muted
              className="size-full object-cover"
            />
          </div>

          {cameraError && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <InfoIcon className="mt-0.5 size-4 shrink-0" />
              {cameraError}
            </p>
          )}

          <Button
            type="button"
            variant={cameraOn ? "outline" : "default"}
            onClick={() => (cameraOn ? stopCamera() : void startCamera())}
          >
            {cameraOn ? (
              <>
                <CameraOffIcon /> Stop camera
              </>
            ) : (
              <>
                <CameraIcon /> Use camera
              </>
            )}
          </Button>

          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(entry);
            }}
          >
            <Label htmlFor="guest-code">Or type the guest code</Label>
            <div className="flex gap-2">
              <Input
                id="guest-code"
                ref={entryBox}
                data-testid="guest-code-input"
                value={entry}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="abcd2345efgh"
                onChange={(e) => setEntry(e.target.value)}
              />
              <Button type="submit" disabled={!entry.trim() || busy}>
                Check in
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result && <ResultCard result={result} />}
    </main>
  );
};

const ResultCard: FC<{ result: Result }> = ({ result }) => {
  if (result.kind === "unknown") {
    return (
      <Card className="border-amber-500/50" data-testid="scan-result">
        <CardContent className="flex items-start gap-3 p-4">
          <XCircleIcon className="mt-0.5 size-5 text-amber-600" />
          <div>
            <p className="font-medium">Not on this guest list</p>
            <p className="text-sm text-muted-foreground">
              That code belongs to a different event, or does not exist.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (result.kind === "error") {
    return (
      <Card className="border-destructive/50" data-testid="scan-result">
        <CardContent className="flex items-start gap-3 p-4">
          <XCircleIcon className="mt-0.5 size-5 text-destructive" />
          <p className="font-medium">{result.message}</p>
        </CardContent>
      </Card>
    );
  }

  const { guest, repeat } = result;

  return (
    <Card
      className={repeat ? "border-amber-500/50" : "border-emerald-500/50"}
      data-testid="scan-result"
    >
      <CardContent className="flex items-start gap-3 p-4">
        {repeat ? (
          <InfoIcon className="mt-0.5 size-5 text-amber-600" />
        ) : (
          <CheckCircle2Icon className="mt-0.5 size-5 text-emerald-600" />
        )}
        <div className="flex flex-col gap-0.5">
          <p className="text-lg font-semibold">
            {[guest.salutation, guest.name].filter(Boolean).join(" ")}
          </p>
          {guest.group && (
            <p className="text-sm text-muted-foreground">{guest.group}</p>
          )}
          <p className="text-sm" data-testid="scan-status">
            {repeat
              ? `Already arrived at ${formatTime(guest.checkedInAt)}`
              : `Checked in · ${guest.checkedInCount ?? guest.seats} ${
                  (guest.checkedInCount ?? guest.seats) === 1 ? "person" : "people"
                }`}
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * A scan may be the guest's whole personalised URL or just the code.
 *
 * The QR on a guest's page encodes the URL — so that scanning it with any
 * ordinary phone camera opens the invitation — while an usher typing by hand
 * enters the bare code. Both have to reach the same place.
 */
const extractCode = (raw: string): string => {
  const value = raw.trim();
  if (!value) return "";

  if (value.includes("://") || value.includes("?to=")) {
    try {
      const url = new URL(value, "https://placeholder.invalid");
      return url.searchParams.get("to")?.trim() ?? "";
    } catch {
      return "";
    }
  }

  return value;
};

const formatTime = (iso: string | null): string => {
  if (!iso) return "earlier";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "earlier";
  }
};
