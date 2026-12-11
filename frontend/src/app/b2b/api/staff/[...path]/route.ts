import { STAFF_SCOPE, proxyToBackend } from "@/features/b2b/server/proxy";

type Ctx = { params: Promise<{ path: string[] }> };

const handle = async (request: Request, ctx: Ctx) => proxyToBackend(request, (await ctx.params).path, STAFF_SCOPE);

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
