"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  LogOut,
  MessagesSquare,
  Paperclip,
  Search,
  SendHorizontal,
  X,
  LoaderCircle,
} from "lucide-react";
import {
  api,
  Chat,
  get,
  logout,
  Message,
  renew,
  set,
  User,
  useChat,
} from "./store";
import { Brand, Artwork } from "./brand";

const time = (date: string) =>
  new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (date: string) =>
  new Date(date).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function Avatar({ user }: { user: User }) {
  const online = useChat((s) => s.connected && s.online[user.id]);
  return (
    <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-neutral-600 to-neutral-800 text-sm font-semibold">
      {user.name
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()}
      {online && (
        <span
          title="Online"
          className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-neutral-900 bg-emerald-400"
        />
      )}
    </span>
  );
}
export default function ChatView({ me, token }: { me: User; token: string }) {
  const { chats, selected, connected } = useChat();
  const [query, search] = useState("");
  const [result, found] = useState<Chat | null>();
  const [error, fail] = useState("");
  const socket = useMemo(
    () =>
      io({ autoConnect: false, transports: ["websocket"], auth: { token } }),
    [token],
  );
  const ids = [
    ...new Set(
      [selected?.id, result?.id, me.id, ...chats.map((c) => c.id)].filter(
        Boolean,
      ),
    ),
  ]
    .slice(0, 500)
    .join(",");
  useEffect(() => {
    let active = true,
      sequence = 0;
    async function load() {
      const seq = ++sequence;
      try {
        const list = await api<Chat[]>("chats");
        if (active && seq === sequence) {
          set({ chats: list });
          fail("");
        }
      } catch (e) {
        if (active) fail((e as Error).message);
      }
    }
    socket.on("connect", () => {
      set({ connected: true });
      void load();
    });
    socket.on("disconnect", (reason) => {
      set({ connected: false, online: {} });
      if (reason === "io server disconnect") void renew();
    });
    socket.on("connect_error", (err) => {
      if (err.message === "Unauthorized") void renew();
    });
    socket.on("message", load).on("read", load);
    socket.on("presence", (id: string, value: boolean) =>
      set((s) => ({ online: { ...s.online, [id]: value } })),
    );
    socket.connect();
    void load();
    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
      set({ connected: false, online: {} });
    };
  }, [socket]);
  useEffect(() => {
    if (connected) socket.emit("watch", ids.split(","));
  }, [connected, ids, socket]);
  const email = query.trim();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  useEffect(() => {
    found(undefined);
    if (!valid) return;
    let active = true;
    const timer = setTimeout(
      () =>
        api<User | null>("search?email=" + encodeURIComponent(email))
          .then((user) => {
            if (active) found(user);
          })
          .catch((e) => {
            if (active) fail(e.message);
          }),
      300,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [email, valid]);
  const list = email ? (result ? [result] : []) : chats;
  return (
    <main className="flex h-dvh overflow-hidden">
      <aside
        className={
          (selected ? "hidden " : "flex ") +
          "w-full flex-col border-r border-white/10 bg-[#111112] md:flex md:w-[340px] lg:w-[380px]"
        }
      >
        <div className="px-5 pt-6 pb-4">
          <Brand />
          <label className="field mt-7 h-11 text-sm">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search by email"
              aria-label="Search by email"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <h2 className="mt-6 text-[13px] font-medium text-neutral-400">
            {email ? "Search results" : "Messages"}
          </h2>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3">
          {error && <p role="alert">{error}</p>}
          {!list.length && (
            <p className="px-2 py-5 text-sm text-neutral-400">
              {email
                ? !valid
                  ? "Enter a full email address."
                  : result === undefined
                    ? "Searching…"
                    : "No other account found."
                : "No conversations yet."}
            </p>
          )}
          {list.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                set({ selected: c });
                search("");
              }}
              className={
                "flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left hover:bg-white/5 " +
                (selected?.id === c.id ? "bg-white/10" : "")
              }
            >
              <Avatar user={c} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block truncate text-sm text-neutral-400">
                  {c.last
                    ? (c.last.fromId === me.id ? "You: " : "") +
                      (c.last.text || "Attachment")
                    : c.email}
                </span>
              </span>
              {c.last && (
                <span className="flex flex-col items-end gap-1 text-xs text-neutral-400">
                  {day(c.last.createdAt) === day(new Date().toISOString())
                    ? time(c.last.createdAt)
                    : day(c.last.createdAt)}
                  {!!c.unread && (
                    <b className="rounded-full bg-white px-2 py-0.5 text-black">
                      {c.unread}
                    </b>
                  )}
                </span>
              )}
            </button>
          ))}
        </div>
        <footer className="flex items-center gap-3 border-t border-white/10 p-5">
          <Avatar user={me} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{me.name}</div>
            <div className="truncate text-xs text-neutral-400">
              {connected ? me.email : "Reconnecting…"}
            </div>
          </div>
          <button
            className="icon"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => logout().catch((e) => fail(e.message))}
          >
            <LogOut size={19} />
          </button>
        </footer>
      </aside>
      {selected ? (
        <Thread key={selected.id} socket={socket} peer={selected} me={me} />
      ) : (
        <section className="art hidden flex-1 flex-col items-center justify-center overflow-hidden md:flex">
          <div className="w-64">
            <Artwork />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">
            Start a conversation
          </h2>
          <p className="mt-2 text-sm text-neutral-400">
            Search for someone by email or open a chat.
          </p>
        </section>
      )}
    </main>
  );
}

function Media({ message }: { message: Message }) {
  const [url, change] = useState("");
  useEffect(() => {
    let active = true;
    let src = "";
    api<Blob>("media/" + message.id)
      .then((blob) => {
        if (active) {
          src = URL.createObjectURL(blob);
          change(src);
        }
      })
      .catch(() => {
        if (active) change("error");
      });
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [message.id]);
  if (!url) return <LoaderCircle className="animate-spin" />;
  if (url === "error") return <span>Media unavailable</span>;
  if (message.mime?.startsWith("audio"))
    return <audio controls src={url} className="max-w-full" />;
  if (message.mime?.startsWith("video"))
    return <video controls src={url} className="max-h-72 rounded-lg" />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} className="max-h-72 rounded-lg" alt="Shared image" />
    </a>
  );
}
function Thread({
  socket,
  peer,
  me,
}: {
  socket: Socket;
  peer: User;
  me: User;
}) {
  const { online, connected } = useChat();
  const [rows, update] = useState<Message[]>([]);
  const [more, showMore] = useState(false);
  const [busy, wait] = useState(false);
  const [text, type] = useState("");
  const [file, attach] = useState<File>();
  const [error, fail] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const last = rows.at(-1);
  function merge(batch: Message[]) {
    update((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const m of batch) if (!map.get(m.id)?.readAt) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.id - b.id);
    });
  }
  async function history(before?: number) {
    try {
      const batch = await api<Message[]>(
        "messages/" + peer.id + (before ? "?before=" + before : ""),
      );
      merge(batch);
      showMore(batch.length === 50);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    function incoming(m: Message) {
      if (m.fromId === peer.id || m.toId === peer.id) merge([m]);
    }
    function receipt(r: { fromId: string; toId: string; through: number }) {
      update((prev) =>
        prev.map((m) =>
          m.fromId === r.fromId && m.toId === r.toId && m.id <= r.through
            ? { ...m, readAt: new Date().toISOString() }
            : m,
        ),
      );
    }
    const reload = () => void history();
    socket.on("message", incoming).on("read", receipt).on("connect", reload);
    reload();
    return () => {
      socket
        .off("message", incoming)
        .off("read", receipt)
        .off("connect", reload);
    };
  }, [socket, peer.id]);
  useEffect(() => {
    bottom.current?.scrollIntoView();
    const read = () => {
      if (
        last &&
        !document.hidden &&
        rows.some((m) => m.toId === me.id && !m.readAt)
      )
        void api("read/" + peer.id, { through: last.id }).catch((e) =>
          fail(e.message),
        );
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [last?.id, connected]);
  async function send() {
    if (busy || (!text.trim() && !file)) return;
    wait(true);
    fail("");
    const data = new FormData();
    data.set("text", text);
    if (file) data.set("media", file);
    try {
      merge([await api<Message>("messages/" + peer.id, data)]);
      type("");
      attach(undefined);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-white/10 bg-[#111112] px-4 py-4 sm:px-7">
        <button
          className="icon md:hidden"
          aria-label="Back"
          onClick={() => set({ selected: null })}
        >
          <ArrowLeft />
        </button>
        <Avatar user={peer} />
        <div className="min-w-0">
          <h2 className="truncate font-semibold" title={peer.email}>
            {peer.name}
          </h2>
          <p className="text-xs text-neutral-400">
            {!connected
              ? "Reconnecting…"
              : online[peer.id]
                ? "Online"
                : "Offline"}
          </p>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-[6%]">
        {more && (
          <button
            className="mx-auto block text-xs text-neutral-400"
            onClick={() => history(rows[0].id)}
          >
            Load older messages
          </button>
        )}
        {!rows.length && (
          <p className="mt-20 text-center text-sm text-neutral-400">
            Send your first message to {peer.name}.
          </p>
        )}
        {rows.map((m, i) => {
          const mine = m.fromId === me.id;
          return (
            <div key={m.id}>
              {(!i || day(rows[i - 1].createdAt) !== day(m.createdAt)) && (
                <div className="my-5 text-center text-xs text-neutral-500">
                  {day(m.createdAt)}
                </div>
              )}
              <div
                className={
                  "my-1.5 w-fit max-w-[82%] rounded-2xl px-4 py-2.5 text-[15px] sm:max-w-[70%] " +
                  (mine
                    ? "ml-auto rounded-br-sm bg-neutral-200 text-black"
                    : "rounded-bl-sm bg-[#262628]")
                }
              >
                {m.mime && <Media message={m} />}
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {m.text}
                </p>
                <span className="mt-1 flex items-center justify-end gap-1 text-[11px] opacity-65">
                  {time(m.createdAt)}
                  {mine &&
                    (m.readAt ? (
                      <CheckCheck aria-label="Read" size={16} />
                    ) : (
                      <Check aria-label="Sent" size={15} />
                    ))}
                </span>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <footer className="px-3 pt-2 pb-5 sm:px-[5%]">
        {error && (
          <p className="mb-2" role="alert">
            {error}
          </p>
        )}
        {file && (
          <div className="mb-2 flex items-center gap-2 text-sm">
            <span className="truncate">{file.name}</span>
            <button
              aria-label="Remove file"
              className="icon"
              onClick={() => attach(undefined)}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#1a1a1c] p-2 focus-within:border-white/30">
          <input
            type="file"
            hidden
            ref={fileInput}
            accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,audio/mpeg,audio/ogg,audio/wav"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f && f.size > 16 * 1024 * 1024)
                return fail("Choose a file up to 16 MB.");
              fail("");
              attach(f);
            }}
          />
          <button
            disabled={busy}
            className="icon"
            aria-label="Attach media"
            title="Attach media"
            onClick={() => fileInput.current?.click()}
          >
            <Paperclip size={21} />
          </button>
          <textarea
            rows={1}
            readOnly={busy}
            className="max-h-32 resize-none py-2 [field-sizing:content]"
            placeholder="Type a message"
            maxLength={4000}
            value={text}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button
            aria-label="Send"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-black"
            disabled={busy || (!text.trim() && !file)}
            onClick={send}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <SendHorizontal size={19} />
            )}
          </button>
        </div>
      </footer>
    </section>
  );
}
