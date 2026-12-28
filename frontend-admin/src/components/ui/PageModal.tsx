import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/utils";
import { Modal, type ModalSize } from "./Modal";

interface PageModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  size?: ModalSize;
  children: ReactNode;
  footer?: ReactNode;
}

const WIDTH: Record<ModalSize, string> = { sm: "max-w-xl", md: "max-w-2xl", lg: "max-w-3xl", xl: "max-w-5xl" };

// The slot is part of the dashboard layout and never moves; React re-reads it after mount, once the layout is in the page.
const noSubscription = () => () => {};
const findSlot = () => document.getElementById("admin-page-slot");

/**
 * Drop-in replacement for <Modal> that shows the content as a page in the dashboard's content
 * area (sidebar and navbar stay) instead of a popup. Falls back to a popup outside the dashboard.
 */
export function PageModal({ isOpen, onClose, title, size = "md", children, footer }: PageModalProps) {
  const slot = useSyncExternalStore(noSubscription, findSlot);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  if (!slot) return <Modal isOpen={isOpen} onClose={onClose} title={title} size={size} footer={footer}>{children}</Modal>;
  return createPortal(
    <div role="region" aria-label={title} className="px-6 py-6">
      <button type="button" onClick={onClose} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-900"><ArrowLeft className="h-4 w-4" /> Back</button>
      <h1 className="mb-4 text-xl font-semibold text-gray-900">{title}</h1>
      <div className={cn("rounded-xl border border-gray-200 bg-white shadow-sm", WIDTH[size])}>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="border-t border-gray-100 px-5 py-4">{footer}</div>}
      </div>
    </div>,
    slot,
  );
}
