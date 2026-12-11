import type { Metadata } from "next";
import { DeparturesOps } from "@/features/b2b/ops/DeparturesOps";

export const metadata: Metadata = { title: "Departures and manifests" };
export default function Page() { return <DeparturesOps />; }
