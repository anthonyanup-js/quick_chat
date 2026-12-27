import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

test.use({ channel: "chrome" });
test.skip(
  process.env.LOCAL_SERVICES !== "true",
  "Use a local test database and services",
);
test("verification, live messaging, attachments, refresh and logout", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const url = process.env.APP_URL!;
  const password = randomUUID();
  const suffix = randomUUID().slice(0, 8) + "@example.com";
  const a = await browser.newPage();
  const b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  async function signup(p: Page, name: string) {
    const email = name.toLowerCase() + suffix;
    p.on("pageerror", (err) => console.log(err.message));
    await p.goto(url);
    await p.getByText("Create account").click();
    await p.getByPlaceholder("Your name").fill(name);
    await p.getByPlaceholder("you@example.com").fill(email);
    await p.getByPlaceholder("At least 8 characters").fill(password);
    await p.getByText("Create account").click();
    await expect(p.getByText("Check your email")).toBeVisible();
    const code = readFileSync(".local/server.log", "utf8")
      .split("verification for " + email + " ")
      .at(-1)!
      .slice(0, 6);
    await p.getByPlaceholder("6-digit code").fill("000000");
    await p.getByText("Verify email").click();
    await expect(p.getByText(/Invalid or expired/)).toBeVisible();
    await p.getByPlaceholder("6-digit code").fill(code);
    await p.getByText("Verify email").click();
    await expect(p.getByText("Messages", { exact: true })).toBeVisible();
    return email;
  }
  const alice = await signup(a, "Alice");
  const bob = await signup(b, "Bob");
  await a.getByPlaceholder("Search by email").fill(bob);
  await a.getByText("Bob", { exact: true }).click();
  await expect(a.getByText("Online", { exact: true })).toBeVisible();
  const input = a.getByPlaceholder("Type a message");
  await input.fill("Are you there?");
  await input.press("Enter");
  await b.getByText("Are you there?").click();
  await expect(a.getByLabel("Read", { exact: true })).toBeVisible();
  await b.locator("input[type=file]").setInputFiles({
    name: "image.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await b.getByRole("button", { name: "Send", exact: true }).click();
  await expect(a.getByAltText("Shared image")).toBeVisible();
  const cookie = async () =>
    (await a.context().cookies()).find((c) => c.name === "refresh")!;
  const first = await cookie();
  expect(first.httpOnly).toBe(true);
  await a.reload();
  await a.getByText("Bob", { exact: true }).click();
  expect((await cookie()).value).not.toBe(first.value);
  await expect(a.getByAltText("Shared image")).toBeVisible();
  await b.getByLabel("Back", { exact: true }).click();
  await b.getByLabel("Sign out").click();
  await expect(a.getByText("Offline", { exact: true })).toBeVisible();
  await a.getByLabel("Sign out").click();
  await a.getByPlaceholder("you@example.com").fill(alice);
  await a.getByPlaceholder("Enter your password").fill(password);
  await a.getByRole("button", { name: "Sign in" }).click();
  await expect(a.getByText("Bob", { exact: true })).toBeVisible();
  await a.close();
  await b.close();
});
