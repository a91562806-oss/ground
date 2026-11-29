"use client";

import type { AnchorHTMLAttributes, ReactNode } from "react";
import { reportAttributionStage } from "@/lib/attributionClient";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  children: ReactNode;
};

/** /download 페이지의 App Store 이동 링크 — 클릭 시 유입 측정(appstore_click)을 남긴다 */
export default function AppStoreTrackLink({ onClick, children, ...rest }: Props) {
  return (
    <a
      {...rest}
      onClick={(e) => {
        reportAttributionStage("appstore_click");
        onClick?.(e);
      }}
    >
      {children}
    </a>
  );
}
