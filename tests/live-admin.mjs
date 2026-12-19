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

async function page(width) {
  const p = await browser.newPage({
    baseURL,
    viewport: { width, height: 900 },
  });

  p.setDefaultTimeout(45000);
  p.setDefaultNavigationTimeout(90000);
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

const email = ("staff" + tag + "@example.com").toLowerCase();
const password = randomUUID();
const edited = tag + " revised";
async function submit(p, button, expected = 200) {
  const [response] = await Promise.all([
    p.waitForResponse(
      (r) =>
        r.url() === baseURL + "/api/team" && r.request().method() === "POST",
    ),
    button.click(),
  ]);
  assert.equal(response.status(), expected);
  if (expected === 200) await p.getByText("Saved.", { exact: true }).waitFor();
}
try {
  const admin = await login("admin", 1280);
  const tab = (name) =>
    admin.getByRole("button", { name, exact: true }).click();
  await tab("Staff");
  const form = admin.locator("form");
  async function create(expected) {
    await form.locator("[name=name]").fill(tag);
    await form.locator("[name=email]").fill(email);
    await form.locator("[name=password]").fill(password);
    await submit(admin, form.locator("button"), expected);
  }
  await create(200);
  const person = admin.locator("article").filter({ hasText: email });
  await person.waitFor();
  assert.equal(await form.locator("[name=password]").inputValue(), "");
  console.log("staff created");
  await create(400);
  await admin.getByText(/This email is already registered/).waitFor();
  assert.equal(await person.count(), 1);
  console.log("duplicate rejected");
  const staff = await page(375);
  await staff.goto("/login", { waitUntil: "domcontentloaded" });
  await staff.getByLabel("Email").fill(email);
  await staff.getByLabel("Password").fill(password);
  await staff.locator("form button").click();
  await staff.getByText("Staff dashboard", { exact: true }).waitFor();
  assert.equal(
    await staff.getByRole("button", { name: "Services" }).count(),
    0,
  );
  console.log("new staff signed in");
  await tab("Services");
  const draft = admin.locator("form").filter({ hasText: "New service" });
  await draft.getByLabel("Title").fill(tag);
  await draft.getByLabel("Description").fill("QA only");
  assert.equal(await draft.getByLabel("Published").isChecked(), false);
  await submit(admin, draft.getByText("Save service"));
  const edit = admin
    .locator("form")
    .filter({ has: admin.locator('input[value^="' + tag + '"]') });
  await edit.waitFor();
  console.log("draft created");
  await edit.getByLabel("Title").fill(edited);
  await edit.getByLabel("Description").fill("Updated QA description");
  await submit(admin, edit.getByText("Save service"));
  await admin.reload();
  await tab("Services");
  assert.equal(await edit.getByLabel("Title").inputValue(), edited);
  assert.equal(
    await edit.getByLabel("Description").inputValue(),
    "Updated QA description",
  );
  const guest = await page(375);
  for (const route of ["/services", "/request"]) {
    await guest.goto(route);
    assert.ok(
      (await guest.locator("main").innerText()).includes(
        "General service request",
      ),
    );
    assert.ok(!(await guest.locator("main").innerText()).includes(tag));
  }
  console.log("edits persisted, draft private");
  admin.once("dialog", (d) => d.dismiss());
  await edit.getByText("Remove").click();
  assert.equal(await edit.count(), 1);
  admin.once("dialog", (d) => d.accept());
  await submit(admin, edit.getByText("Remove"));
  await admin.reload();
  await tab("Services");
  await draft.waitFor();
  assert.equal(await edit.count(), 0);
  console.log("cancel and delete passed");
  await tab("Staff");
  admin.once("dialog", (d) => d.accept());
  await submit(admin, person.getByText("Revoke access"));
  await staff.reload();
  await staff.locator("main a[href='/login']").waitFor();
  console.log("revocation enforced");
} finally {
  await browser.close();
  const users = await db.auth.admin.listUsers({ perPage: 1000 });
  assert.ifError(users.error);
  for (const user of users.data.users)
    if (user.email === email) ids.push(user.id);
  const results = await Promise.all([
    db.from("services").delete().in("title", [tag, edited]),
    ...ids.map((id) => db.auth.admin.deleteUser(id)),
  ]);
  for (const result of results) assert.ifError(result.error);
  console.log("cleaned");
}
