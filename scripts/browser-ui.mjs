export async function openWorkspaceLink(page, name) {
  const drawer = page.getByRole("button", { name: "Open navigation menu" })
  await drawer
    .or(page.getByRole("navigation", { name: "Workspace navigation" }))
    .first()
    .waitFor()
  if (await drawer.isVisible()) await drawer.click()
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("link", { name, exact: true })
    .click()
}

export const caseLinks = (page) => page.locator("a[data-case-id]:visible")

export function remainingEquals(page, rupees) {
  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(rupees)
  return page
    .locator("dl > div")
    .filter({ has: page.getByText("Remaining Due", { exact: true }) })
    .getByText(amount, { exact: true })
}

export const draftRow = (page, kind, status) =>
  page
    .getByRole("listitem")
    .filter({
      has: page.getByText(kind, { exact: true }),
    })
    .filter({
      has: page.getByText(status, { exact: true }),
    })
    .first()
