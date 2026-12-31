"use client";

import type { IScannerControls } from "@zxing/browser";
import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";

type State = "off" | "starting" | "on" | CameraProblem;
type CameraProblem = "denied" | "missing" | "busy" | "unsupported";

const PROBLEMS: Record<CameraProblem, string> = {
  denied:
    "This site isn't allowed to use the camera. You can change that in your browser's settings for this site, or type the number instead.",
  missing: "This device doesn't seem to have a camera. Type the number instead.",
  busy: "The camera didn't start. Close any other app that is using it and try again, or type the number instead.",
  unsupported: "This browser can't use the camera here. Type the number instead.",
};

interface BarcodeScannerProps {
  /** Starts right away, for the second thing out of the bag. Otherwise it waits for a tap. */
  startNow: boolean;
  /** Called once with what the bars say. The camera stops first. */
  onRead: (text: string, options: { isUpcE: boolean }) => void;
}

export function BarcodeScanner({ startNow, onRead }: BarcodeScannerProps) {
  const [state, setState] = useState<State>(startNow ? "starting" : "off");
  const video = useRef<HTMLVideoElement>(null);
  const handleRead = useRef(onRead);
  useEffect(() => {
    handleRead.current = onRead;
  });

  const isRunning = state === "starting" || state === "on";
  useEffect(() => {
    if (!isRunning) return;
    let controls: IScannerControls | undefined;
    let isOver = false;
    const stop = () => {
      isOver = true;
      controls?.stop();
    };

    (async () => {
      try {
        // Browsers only offer the camera on secure pages.
        if (!navigator.mediaDevices?.getUserMedia) return setState("unsupported");
        const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (isOver) return;
        const reader = new BrowserMultiFormatOneDReader(
          new Map<unknown, unknown>([
            [
              DecodeHintType.POSSIBLE_FORMATS,
              [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E],
            ],
          ]) as ConstructorParameters<typeof BrowserMultiFormatOneDReader>[0],
          { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 120 },
        );

        let previous = "";
        controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          },
          video.current!,
          (result) => {
            if (!result || isOver) return;
            const text = result.getText();
            // One blurry frame can give a wrong number, so it has to say the same thing twice.
            if (text !== previous) {
              previous = text;
              return;
            }
            stop();
            setState("off");
            handleRead.current(text, { isUpcE: result.getBarcodeFormat() === BarcodeFormat.UPC_E });
          },
        );
        // The page changed while the camera was starting.
        if (isOver) controls.stop();
        else setState("on");
      } catch (error) {
        if (!isOver) setState(problemFrom(error));
      }
    })();
    return stop;
  }, [isRunning]);

  const problem = state in PROBLEMS ? PROBLEMS[state as CameraProblem] : undefined;
  return (
    <div className="grid gap-3">
      <div className="relative grid aspect-4/3 place-items-center overflow-hidden rounded-container border border-border bg-canvas">
        <video
          ref={video}
          muted
          playsInline
          aria-label="What the camera sees"
          hidden={!isRunning}
          className="absolute inset-0 size-full object-cover"
        />
        {isRunning ? (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-[10%] inset-y-[30%] rounded-control border-2 border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.45)]"
            />
            <p
              role="status"
              className="absolute inset-x-0 bottom-0 px-4 py-3 text-center text-sm font-medium text-white"
            >
              {state === "on" ? "Hold the bars inside the box" : "Starting the camera"}
            </p>
          </>
        ) : (
          <Button onClick={() => setState("starting")}>
            <Camera aria-hidden />
            {problem ? "Try the camera again" : "Start the camera"}
          </Button>
        )}
      </div>
      <FormError>{problem}</FormError>
      {isRunning && (
        <Button variant="secondary" className="justify-self-start" onClick={() => setState("off")}>
          Stop the camera
        </Button>
      )}
    </div>
  );
}

function problemFrom(error: unknown): CameraProblem {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  return "busy";
}
