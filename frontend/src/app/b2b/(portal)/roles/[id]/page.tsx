import type { Metadata } from "next";
import { RoleFormView } from "@/features/b2b/components/RoleForm";

export const metadata: Metadata = { title: "Role" };
export default function B2BRoleEditPage() { return <RoleFormView mode="edit" />; }
