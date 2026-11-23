import type { Metadata } from "next";
import { DocumentView } from "@/features/b2b/components/DocumentView";

export const metadata: Metadata = { title: "Document" };
export default function B2BDocumentPage() { return <DocumentView />; }
