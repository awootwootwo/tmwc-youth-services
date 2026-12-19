import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const baseURL = "https://tmwc-youth-services.onrender.com";
const env = process.env;
assert.equal(
  new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname,
  "dcalxzhbrcduacoawqed.supabase.co",
);
const db = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
);
const tag = "QA-" + randomUUID();
const ids = [];
const browser = await chromium.launch({ channel: "chrome" });
const pages = [];
async function page(width) {
  const p = await browser.newPage({
    baseURL,
    viewport: { width, height: 900 },
  });
  pages.push(p);
  p.setDefaultTimeout(18000);
  p.on("pageerror", (err) => console.log("page error", err.name));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
  });
  return p;
}
async function login(role, width) {
  const email = role + tag + "@example.com",
    password = randomUUID();
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.ifError(error);
  ids.push(data.user.id);
  assert.ifError(
    (
      await db
        .from("profiles")
        .insert({ id: data.user.id, email, role, display_name: "QA " + role })
    ).error,
  );
  const p = await page(width);
  await p.goto("/login");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(password);
  await p.locator("form button").click();
  await p.getByText(new RegExp("^" + role + " dashboard$", "i")).waitFor();
  console.log(role, "signed in");
  return p;
}
const card = (p) => p.locator("article").filter({ hasText: tag });
async function check(p, value) {
  await card(p).waitFor();
  assert.equal(await card(p).getByLabel("Status").inputValue(), value);
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "horizontal overflow",
  );
}
async function save(p, label, value) {
  const [done] = await Promise.all([
    p.waitForResponse(
      (r) =>
        r.url() === baseURL + "/api/team" && r.request().method() === "POST",
    ),
    card(p).getByLabel(label).selectOption(value),
  ]);
  assert.equal(done.status(), 200);
  await p.getByText("Saved.", { exact: true }).waitFor();
}
try {
  const guest = await page(375);
  await guest.goto("/");
  await guest.locator(".hero .btn").click();
  await guest.getByLabel("Your name").fill(tag);
  await guest.getByLabel("Email or phone").fill("qa@example.com");
  await guest
    .locator("[name=notes]")
    .fill("Temporary browser check. No action needed.");
  await guest.locator("[name=time]").fill("Saturday afternoon");
  await guest.locator("[name=budget]").fill("Volunteer");
  await guest.getByRole("checkbox").check();
  await guest.getByRole("button", { name: "Send request" }).click();
  await guest.getByText("Request received").waitFor();
  console.log("guest submitted");
  const admin = await login("admin", 1280);
  await check(admin, "pending");
  const staff = await login("staff", 375);
  assert.equal(await card(staff).count(), 0);
  await admin.getByRole("button", { name: "Refresh inbox" }).click();
  await save(admin, "Assigned staff", ids[1]);
  await admin.reload();
  await check(admin, "pending");
  assert.equal(
    await card(admin).getByLabel("Assigned staff").inputValue(),
    ids[1],
  );
  console.log("assignment persisted");
  await staff.getByRole("button", { name: "Refresh inbox" }).click();
  await check(staff, "pending");
  for (const value of ["contacted", "accepted", "completed"]) {
    await save(staff, "Status", value);
    await staff.reload();
    await check(staff, value);
    console.log(value, "persisted");
  }
  await admin.reload();
  await check(admin, "completed");
  console.log("admin verified completion");
  for (const p of [staff, admin]) {
    await p.getByRole("button", { name: "Logout" }).click();
    await p.waitForURL(baseURL + "/");
    await p.goBack();
    assert.equal(await card(p).count(), 0);
  }
  console.log("logout passed");
} finally {
  const results = await Promise.all([
    db.from("service_requests").delete().eq("guest_name", tag),
    ...ids.map((id) => db.auth.admin.deleteUser(id)),
  ]);
  await browser.close();
  for (const result of results) assert.ifError(result.error);
  console.log("test records removed");
}
