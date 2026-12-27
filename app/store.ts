import { create } from "zustand";

export type User = { id: string; name: string; email: string };
export type Message = {
  id: number;
  fromId: string;
  toId: string;
  text: string;
  mime: string | null;
  createdAt: string;
  readAt: string | null;
};
export type Chat = User & { last?: Message; unread?: number };
type Session = { user: User; token: string };
type State = {
  session: Session | null;
  ready: boolean;
  selected: User | null;
  chats: Chat[];
  online: Record<string, boolean>;
  connected: boolean;
};
const initial = {
  session: null,
  selected: null,
  chats: [],
  online: {},
  connected: false,
};
export const useChat = create<State>(() => ({ ...initial, ready: false }));
export const set = useChat.setState;
export const get = useChat.getState;
async function request(path: string, data?: unknown, token?: string) {
  const body = data instanceof FormData ? data : JSON.stringify(data);
  return fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    body,
    headers: {
      ...(typeof body === "string"
        ? { "Content-Type": "application/json" }
        : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
  });
}
async function parse<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const json = await r.json().catch(() => null);
  if (!r.ok) throw Error(json?.error || "Request failed. Try again.");
  return json;
}
export async function auth<T>(path: string, data: unknown) {
  return parse<T>(await request("auth/" + path, data));
}
let refreshing: Promise<void> | undefined;
export function renew() {
  if (!refreshing) {
    const run = async () => {
      const previous = get().session;
      try {
        const response = await request("auth/refresh", {});
        if (previous !== get().session) return;
        if (response.status === 401) set({ ...initial, ready: true });
        else {
          const session = await parse<Session>(response);
          if (previous !== get().session) return;
          set({
            ...(previous?.user.id === session.user.id ? {} : initial),
            session,
            ready: true,
          });
        }
      } catch {
        if (!previous) set({ ready: true });
        else
          setTimeout(() => {
            if (get().session === previous) void renew();
          }, 5000);
      }
    };
    refreshing = (
      navigator.locks
        ? navigator.locks.request("quick-chat-refresh", run)
        : run()
    )
      .then(() => {})
      .finally(() => (refreshing = undefined));
  }
  return refreshing;
}
export async function logout() {
  await auth("logout", {});
  set(initial);
}
export async function api<T>(path: string, data?: unknown): Promise<T> {
  const session = get().session;
  if (!session) throw Error("Signed out");
  let r = await request(path, data, session.token);
  if (r.status === 401) {
    if (get().session === session) await renew();
    if (get().session?.user.id === session.user.id)
      r = await request(path, data, get().session?.token);
  }
  if (get().session?.user.id !== session.user.id) throw Error("Signed out");
  if (path.startsWith("media/") && r.ok) return (await r.blob()) as T;
  return parse<T>(r);
}
