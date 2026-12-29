import { describe, expect, it } from "vitest";

import { isDifferentLogin } from "@/lib/auth/tab-user";
import { shortWorkspaceName, workspaceTitle } from "./workspace";

describe("workspaceTitle", () => {
  it("puts the workspace in front, shortened at a word", () => {
    expect(workspaceTitle("Weora India", "Callback overdue")).toBe("Weora India · Callback overdue");
    expect(workspaceTitle("Revibe Health and Happiness", "Callback overdue")).toBe("Revibe Health and… · Callback overdue");
    expect(shortWorkspaceName("Averyveryverylongsinglename")).toBe("Averyveryverylongsingl…");
  });
  it("leaves the title alone while the name is unknown", () => {
    expect(workspaceTitle(undefined, "Callback overdue")).toBe("Callback overdue");
    expect(workspaceTitle("  ", "Callback overdue")).toBe("Callback overdue");
  });
});

describe("isDifferentLogin", () => {
  it("is true only when the tab changes from one person to another", () => {
    expect(isDifferentLogin("a", "b")).toBe(true);
    expect(isDifferentLogin("a", "a")).toBe(false);
    expect(isDifferentLogin(null, "b")).toBe(false); // first load
    expect(isDifferentLogin("a", null)).toBe(false); // signed out
  });
});
