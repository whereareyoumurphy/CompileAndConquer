import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { programs } from "./programPlugin.ts";

export default defineConfig({
  plugins: [react(), programs()],
  build: { target: "es2022", rolldownOptions: { input: ["index.html", "phone.html", "link.html", "links.html"] } },
  worker: { format: "es" },
  test: {
    // Tests that need a real browser run apart, under vitest.browser.config.ts.
    exclude: [...configDefaults.exclude, "**/*.browser.test.ts"],
  },
});
