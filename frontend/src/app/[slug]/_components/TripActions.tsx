"use client";

import { SharePopover } from "./SharePopover";

/** Title-bar quick action: share. */
export function TripActions({ title, url }: { title: string; url: string }) {
  return (
    <div className="flex items-center gap-2">
      <SharePopover url={url} title={title} iconOnly />
    </div>
  );
}
