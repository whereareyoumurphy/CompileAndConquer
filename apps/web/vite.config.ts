import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    // Tests that need a real browser run apart, under vitest.browser.config.ts.
    exclude: [...configDefaults.exclude, "**/*.browser.test.ts"],
  },
});
