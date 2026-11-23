import type { Metadata } from "next";
import { AccountView } from "@/features/b2b/components/AccountView";

export const metadata: Metadata = { title: "My account" };
export default function B2BAccountPage() { return <AccountView />; }
