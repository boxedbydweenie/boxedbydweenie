import { useSyncExternalStore } from "react";
import { createStore } from "@/lib/store";

/**
 * Small per-phone memory for the home screen:
 * - what the person decided for an occasion (gift, message, or no gift this time)
 * - which set-up steps are done, and whether the set-up card was dismissed.
 * Kept on this device only; nothing here is sent to the server.
 */

export type Plan = "message" | "none";

/** Key for one occurrence of a person's date, e.g. "p1@2026-11-30". */
export const planKey = (personId: string, dateIso: string) => `${personId}@${dateIso}`;

const plansStore = createStore<Record<string, Plan>>("bbd-occasion-plans", {});

export const usePlans = () =>
  useSyncExternalStore(plansStore.subscribe, plansStore.get, plansStore.server);

export function setPlan(key: string, plan: Plan | null) {
  const next = { ...plansStore.get() };
  if (plan) next[key] = plan;
  else delete next[key];
  plansStore.set(next);
}

export type TodoId = "notify" | "install" | "invite";
const todoStore = createStore<{ done: TodoId[]; hidden: boolean }>("bbd-setup", {
  done: [],
  hidden: false,
});

export const useSetup = () =>
  useSyncExternalStore(todoStore.subscribe, todoStore.get, todoStore.server);

export function markTodoDone(id: TodoId) {
  const cur = todoStore.get();
  if (!cur.done.includes(id)) todoStore.set({ ...cur, done: [...cur.done, id] });
}

export function hideSetup() {
  todoStore.set({ ...todoStore.get(), hidden: true });
}
