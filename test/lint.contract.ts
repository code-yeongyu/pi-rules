import { execFile } from "node:child_process";

import { describe, expect, it } from "vitest";

function runBun(args: string[], input: string): Promise<{ status: number; output: string }> {
	return new Promise((resolve, reject) => {
		const child = execFile("bun", args, { timeout: 4500 }, (error, stdout, stderr) => {
			if (error && error.code !== 1) return reject(error);
			resolve({ status: error ? 1 : 0, output: stdout + stderr });
		});
		child.stdin?.on("error", reject).end(input);
	});
}

const lint = ["lint", "--no-script", "--stdin", "--stdin-filename=test/fixture.ts", "--format=unix"];

describe("Bun tooling", () => {
	it("#given invalid TypeScript #when lint runs #then native, typed and project rules report errors", async () => {
		// given
		const input = `
			import { Stats } from "node:fs";
			export let n: any = 1;
			export function size(stat?: Stats) { return stat!.size + n; }
			export function bad(i: number) { return Math.abs(i += 1); }
			Promise.resolve(42);
			if (n == 2) console.log(n);
		`;

		// when
		const { status, output } = await runBun(lint, input);

		// then
		expect(status).toBe(1);
		for (const rule of [
			"typescript(consistent-type-imports)",
			"typescript(no-explicit-any)",
			"typescript(no-non-null-assertion)",
			"eslint(prefer-const)",
			"eslint(eqeqeq)",
			"typescript(no-floating-promises)",
			"project(no-assign-in-expressions)",
		]) {
			expect(output).toContain(`[Error/${rule}]`);
		}
	});

	it("#given allowed syntax #when lint runs #then exceptions and standalone assignments still work", async () => {
		// given
		const input = String.raw`
			import type { Stats } from "fs";
			export interface Empty {}
			export function check(stat: Stats) {
				let count = 0;
				let i;
				for (i = 0; i < stat["size"]; i += 1) count += 1;
				return /\x00/.test(String(count));
			}
		`;

		// when
		const result = await runBun(lint, input);

		// then
		expect(result.status, result.output).toBe(0);
	});

	it("#given unsorted imports and a long line #when formatted #then Bun uses project settings", async () => {
		// given
		const line = 'return ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota"];';
		const input = `import { z } from "./local.js";\nimport { join } from "node:path";\nfunction example(){${line}}`;

		// when
		const { status, output } = await runBun(["fmt", "--no-script", "--stdin-filepath=test/fixture.ts"], input);

		// then
		expect(status, output).toBe(0);
		expect(output).toMatch(/^import \{ join \} from "node:path";/);
		expect(output).toContain(`\n\t${line}\n`);
	});
});
