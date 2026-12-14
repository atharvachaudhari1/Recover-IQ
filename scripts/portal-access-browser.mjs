import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"
import { db, id, options, runtime } from "./local-demo.mjs"

async function signIn(page, email, password, role = "") {
  await page.getByLabel("Sign in as").selectOption(role)
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
}

export async function checkPortalAccess(browser, url) {
  const config = runtime()
  const admin = createClient(config.url, config.admin, options).auth.admin
  const context = await browser.newContext({
    viewport: { width: 320, height: 760 },
  })
  const page = await context.newPage()
  const email = `invite-${randomUUID()}@example.test`
  const password = randomUUID()
  const existingPassword = readFileSync(".env.demo.local", "utf8").trim()
  let invitedId

  try {
    await page.goto(url + "/sign-in")
    await signIn(
      page,
      "cedar.borrower@example.test",
      existingPassword,
      "executive",
    )
    await page.getByRole("heading", { name: "Role unavailable" }).waitFor()
    assert.equal(page.url(), url + "/sign-in")
    await page.getByRole("button", { name: "Continue as Borrower" }).click()
    await page.waitForURL(url + "/borrower")
    await page.goto(url + "/executive")
    await page.getByRole("heading", { name: "Page unavailable" }).waitFor()
    await page.getByRole("button", { name: "Sign out" }).click()
    await page.waitForURL(url + "/sign-in")

    await page.getByRole("link", { name: "Create an account" }).click()
    await page.waitForURL(url + "/create-account")
    await page.reload()
    await page.getByRole("heading", { name: "Create an account" }).waitFor()
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )

    const code = page.getByLabel("Invitation code")
    const newPassword = page.getByLabel("New password", { exact: true })
    const confirmation = page.getByLabel("Confirm password")
    const setup = page.getByRole("button", { name: "Set up account" })
    await code.fill("invalid-invitation")
    await newPassword.fill(password)
    await confirmation.fill(password)
    await setup.click()
    await page
      .getByRole("alert")
      .filter({ hasText: "This invitation is invalid or expired." })
      .waitFor()

    const { data, error } = await admin.generateLink({ type: "invite", email })
    assert.ifError(error)
    assert.match(data.user.id, /^[a-f0-9-]{36}$/)
    invitedId = data.user.id
    await code.fill(data.properties.hashed_token)
    await confirmation.fill(randomUUID())
    await setup.click()
    await page
      .getByRole("alert")
      .filter({ hasText: "The passwords must match." })
      .waitFor()
    await confirmation.fill(password)
    await setup.click()
    await page.getByRole("heading", { name: "Account set up" }).waitFor()
    await page.getByRole("link", { name: "Sign in", exact: true }).click()
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor()
    await signIn(page, email, password, "executive")
    await page.getByRole("heading", { name: "Access unavailable" }).waitFor()
    assert.equal(page.url(), url + "/sign-in")
    await page.getByRole("button", { name: "Sign out" }).click()
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor()

    await page.getByRole("link", { name: "Create an account" }).click()
    await code.fill(data.properties.hashed_token)
    await newPassword.fill(password)
    await confirmation.fill(password)
    await setup.click()
    await page
      .getByRole("alert")
      .filter({ hasText: "This invitation is invalid or expired." })
      .waitFor()
    await page.getByRole("link", { name: "Back to sign in" }).click()

    db(`insert into public.memberships(org_id,user_id,role) values
        ('${id("cedar")}','${invitedId}','l2'),
        ('${id("lotus")}','${invitedId}','executive');`)
    await signIn(page, email, password, "l2")
    await page.waitForURL(url + "/l2")
    await page.reload()
    await page.getByRole("heading", { name: "Cases", exact: true }).waitFor()
    await page.getByRole("button", { name: "Sign out" }).click()
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor()
    await signIn(page, email, password, "executive")
    await page.waitForURL(url + "/executive")
    await page.getByRole("heading", { name: "Cases", exact: true }).waitFor()

    console.log(
      "Portal access passed: role denial, authorized role selection and restore, invitation validation, replay denial and isolated account setup.",
    )
  } finally {
    await context.close()
    if (invitedId) {
      db(`delete from public.memberships where user_id='${invitedId}';`)
      const { error } = await admin.deleteUser(invitedId)
      assert.ifError(error)
    }
  }
}
