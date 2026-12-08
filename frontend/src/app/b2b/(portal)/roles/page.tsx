import type { Metadata } from "next";
import { RolesView } from "@/features/b2b/components/TeamView";

export const metadata: Metadata = { title: "Roles" };
export default function B2BRolesPage() { return <RolesView />; }
