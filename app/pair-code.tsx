"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  InputGroup,
  InputGroupInput,
  InputGroupButton,
  InputGroupAddon,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";

export function PairCode({ value, label }: { value: string; label: string }) {
  const [image, setImage] = useState<{ src: string; size: number } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    import("qrcode")
      .then(async ({ default: qr }) => {
        const options = {
          scale: 6,
          margin: 4,
          errorCorrectionLevel: "L" as const,
        };
        const size =
          qr.create(value, options).modules.size + 2 * options.margin;
        const src = await qr.toDataURL(value, options);
        if (active) setImage({ src, size });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [value]);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);
  return (
    <div className="pair-code">
      {image ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={image.src}
          style={{ "--qr-grid": image.size + "px" } as React.CSSProperties}
          alt={label + " QR code"}
        />
      ) : failed ? (
        <p>QR code unavailable. Copy the text below.</p>
      ) : (
        <Spinner aria-label="Preparing QR code" />
      )}
      <InputGroup>
        <InputGroupInput
          readOnly
          ref={input}
          aria-label={label}
          value={value}
          onFocus={(e) => e.target.select()}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value);
                setCopied(true);
              } catch {
                input.current?.focus();
                input.current?.select();
              }
            }}
          >
            {copied ? (
              <Check data-icon="inline-start" />
            ) : (
              <Copy data-icon="inline-start" />
            )}
            {copied ? "Copied" : "Copy"}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
