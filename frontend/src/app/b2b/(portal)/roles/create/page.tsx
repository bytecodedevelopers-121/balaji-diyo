import type { Metadata } from "next";
import { RoleFormView } from "@/features/b2b/components/RoleForm";

export const metadata: Metadata = { title: "New role" };
export default function B2BRoleCreatePage() { return <RoleFormView mode="create" />; }
