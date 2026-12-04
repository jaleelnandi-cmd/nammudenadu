import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

// The store contains only a request-scoped credential. Never put a mutable
// current-user value on globalThis; concurrent requests must stay isolated.
const globals = globalThis as typeof globalThis & {
  __nattuAdminRequestContext?: AsyncLocalStorage<string>;
};
const context = globals.__nattuAdminRequestContext ?? new AsyncLocalStorage<string>();
globals.__nattuAdminRequestContext = context;

export function withAdminSessionToken<T>(token: string, task: () => Promise<T>): Promise<T> {
  return context.run(token, task);
}

export function getScopedAdminSessionToken(): string | undefined {
  return context.getStore();
}
