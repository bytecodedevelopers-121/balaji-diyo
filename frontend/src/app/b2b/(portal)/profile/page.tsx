import type { Metadata } from "next";
import { ProfileView } from "@/features/b2b/components/ProfileView";

export const metadata: Metadata = { title: "Agency profile" };
export default function B2BProfilePage() { return <ProfileView />; }
