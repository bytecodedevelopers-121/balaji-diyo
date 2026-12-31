import { AsyncLocalStorage } from 'node:async_hooks';

/** What code far below the controller (audit entries) may need to know about the current request. */
interface RequestContext {
  ip: string | null;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const runInRequestContext = <T>(context: RequestContext, fn: () => T): T => storage.run(context, fn);

/** The caller's address; null outside a request (scheduled jobs). */
export const currentClientIp = (): string | null => storage.getStore()?.ip ?? null;
