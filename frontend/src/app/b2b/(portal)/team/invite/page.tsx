import type { Metadata } from "next";
import { InviteUserView } from "@/features/b2b/components/InviteUserForm";

export const metadata: Metadata = { title: "Invite user" };
export default function InviteUserPage() { return <InviteUserView />; }
