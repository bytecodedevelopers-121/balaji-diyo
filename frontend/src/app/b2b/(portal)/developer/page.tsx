import type { Metadata } from "next";
import { DeveloperView } from "@/features/b2b/components/DeveloperView";

export const metadata: Metadata = { title: "Developer" };
export default function B2BDeveloperPage() { return <DeveloperView />; }
