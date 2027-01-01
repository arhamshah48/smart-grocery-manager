"use client";

import { Camera, FileUp } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";

interface PhotoPickerProps {
  /** What the file shows, for people who hear the page: "Receipt file". */
  fileLabel: string;
  isPending: boolean;
  onFile: (file: File) => void;
}

/** Takes a photo where there is a touch screen, or chooses a photo or a PDF. */
export function PhotoPicker({ fileLabel, isPending, onFile }: PhotoPickerProps) {
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const input = {
    type: "file",
    className: "hidden",
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      // So choosing the same file again after an error counts as a change.
      event.target.value = "";
      if (file && !isPending) onFile(file);
    },
  };
  return (
    <>
      <input {...input} ref={camera} aria-label="Photo" accept="image/*" capture="environment" />
      <input
        {...input}
        ref={picker}
        aria-label={fileLabel}
        accept="image/jpeg,image/png,image/webp,application/pdf"
      />
      <div className="flex flex-wrap gap-2">
        {/* Only where there is a touch screen, because a computer would just open its files. */}
        <Button
          className="hidden pointer-coarse:inline-flex"
          isPending={isPending}
          onClick={() => camera.current?.click()}
        >
          {!isPending && <Camera aria-hidden />}
          Take a photo
        </Button>
        <Button
          variant="secondary"
          className="pointer-fine:border-primary pointer-fine:bg-primary pointer-fine:text-primary-foreground pointer-fine:hover:bg-primary-hover"
          isPending={isPending}
          onClick={() => picker.current?.click()}
        >
          {!isPending && <FileUp aria-hidden />}
          Choose a photo or PDF
        </Button>
      </div>
    </>
  );
}
