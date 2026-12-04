"use client";

import { Camera } from "lucide-react";
import { SharePopover } from "./SharePopover";

const roundButton =
  "grid size-9 place-items-center rounded-full bg-logo-navy text-white transition-opacity hover:opacity-90";

/** Title-bar quick actions: jump to the photo gallery, share. */
export function TripActions({ title, url }: { title: string; url: string }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="View photos"
        onClick={() => document.getElementById("trip-hero")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        className={roundButton}
      >
        <Camera aria-hidden="true" className="size-4" />
      </button>
      <SharePopover url={url} title={title} iconOnly />
    </div>
  );
}
