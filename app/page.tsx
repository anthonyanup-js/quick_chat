"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  UserRound,
  LoaderCircle,
} from "lucide-react";
import { Artwork, Brand } from "./brand";
import { auth, set, renew, useChat } from "./store";
import ChatView from "./chat";

export default function Page() {
  const { ready, session } = useChat();
  useEffect(() => {
    void renew();
  }, []);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(renew, 13 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [session]);
  if (!ready)
    return (
      <div className="grid h-dvh place-items-center">
        <Brand />
      </div>
    );
  return session ? (
    <ChatView key={session.user.id} me={session.user} token={session.token} />
  ) : (
    <Account />
  );
}
function Account() {
  const [mode, change] = useState<"login" | "register" | "verify">("login");
  const [show, toggle] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [id, identify] = useState("");
  const [form, update] = useState({
    email: "",
    name: "",
    password: "",
    code: "",
  });
  const verify = mode === "verify",
    register = mode === "register";
  async function submit(action = mode) {
    wait(true);
    fail("");
    try {
      if (action === "register") {
        const result = await auth<{ id: string }>("register", form);
        identify(result.id);
        change("verify");
        update({ ...form, code: "" });
      } else
        set({
          session: await auth(action, verify ? { id, code: form.code } : form),
        });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function switchMode() {
    change(mode === "login" ? "register" : "login");
    fail("");
    toggle(false);
    update({ ...form, password: "", code: "" });
  }
  function field(key: keyof typeof form, label: string, placeholder: string) {
    const password = key === "password";
    const Icon = password ? LockKeyhole : key === "name" ? UserRound : Mail;
    return (
      <label className="block text-sm font-medium">
        {label}
        <span className="field mt-2">
          <Icon size={18} />
          <input
            required
            type={
              password && !show
                ? "password"
                : key === "email"
                  ? "email"
                  : "text"
            }
            placeholder={placeholder}
            value={form[key]}
            autoComplete={
              password
                ? register
                  ? "new-password"
                  : "current-password"
                : key === "code"
                  ? "one-time-code"
                  : key
            }
            inputMode={key === "code" ? "numeric" : undefined}
            minLength={password ? 8 : 1}
            maxLength={
              key === "name" ? 60 : key === "code" ? 6 : password ? 72 : 190
            }
            onChange={(e) => update({ ...form, [key]: e.target.value })}
          />
          {password && (
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => toggle(!show)}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          )}
        </span>
      </label>
    );
  }
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="art relative hidden place-items-center overflow-hidden border-r border-white/10 lg:grid">
        <div className="absolute top-10 left-12 z-10">
          <Brand />
        </div>
        <div className="w-[92%] max-w-[720px]">
          <Artwork />
        </div>
      </section>
      <section className="grid place-items-center px-7 py-10">
        <div className="w-full max-w-[390px]">
          <div className="mb-14 lg:hidden">
            <Brand />
          </div>
          <h1 className="text-[34px] leading-tight tracking-[-.04em] font-semibold">
            {verify
              ? "Check your email"
              : register
                ? "Create your account"
                : "Welcome back"}
          </h1>
          <p className="mt-2 mb-9 text-[15px] text-neutral-400">
            {verify
              ? "Enter the six-digit code sent to " + form.email + "."
              : register
                ? "Sign up to start chatting."
                : "Sign in to your Quick Chat account."}
          </p>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {verify ? (
              field("code", "Verification code", "6-digit code")
            ) : (
              <>
                {register && field("name", "Full name", "Your name")}
                {field("email", "Email address", "you@example.com")}
                {field(
                  "password",
                  "Password",
                  register ? "At least 8 characters" : "Enter your password",
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button
              disabled={busy}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-neutral-100 text-[15px] font-semibold text-black hover:bg-white"
            >
              {verify
                ? "Verify email"
                : register
                  ? "Create account"
                  : "Sign in"}
              {busy ? (
                <LoaderCircle className="animate-spin" size={18} />
              ) : (
                <ArrowRight size={18} />
              )}
            </button>
          </form>
          <div className="mt-7 text-center text-sm text-neutral-400">
            {verify ? (
              <button disabled={busy} onClick={() => submit("register")}>
                Resend code
              </button>
            ) : register ? (
              "Already have an account?"
            ) : (
              "Don’t have an account?"
            )}{" "}
            <button
              className="ml-1 font-semibold text-white hover:underline"
              disabled={busy}
              onClick={switchMode}
            >
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
