"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeBoxProps {
  url: string;
  size?: number;
}

export function QrCodeBox({ url, size = 124 }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    if (!url) return;
    let active = true;
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      color: {
        dark: "#141414",
        light: "#FAF8F3",
      },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl border border-[#141414]/15 bg-[#FAF8F3] flex items-center justify-center font-mono text-[10px] text-[#8A857A]"
      >
        QR...
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5 rounded-xl border border-[#141414]/15 bg-[#FAF8F3] p-2.5 shadow-sm">
      <img
        src={dataUrl}
        alt="Scan QR code to open photo booth"
        width={size}
        height={size}
        className="rounded-md block"
      />
      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#6B675E]">
        SCAN ON PHONE
      </span>
    </div>
  );
}
