import { defineConfig } from "vitest/config";

const isTargetingIntegration = process.argv.some((argument) => argument.includes("test/integration"));
// The lint contract needs the pinned Bun CLI; keep `npm test` Node-only.
const isTargetingLint = process.argv.includes("test/lint.contract.ts");

export default defineConfig({
	test: {
		include: isTargetingLint ? ["test/lint.contract.ts"] : ["test/**/*.test.ts"],
		exclude: isTargetingIntegration ? [] : ["test/integration/**"],
		environment: "node",
		setupFiles: ["./test/setup.ts"],
	},
});
