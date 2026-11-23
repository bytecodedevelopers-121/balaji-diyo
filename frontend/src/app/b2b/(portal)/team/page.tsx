import type { Metadata } from "next";
import { TeamView } from "@/features/b2b/components/TeamView";

export const metadata: Metadata = { title: "Team" };
export default function B2BTeamPage() { return <TeamView />; }
