import { execFile } from "node:child_process";

import { describe, expect, it } from "vitest";

import { parityFixtures } from "./lint-fixtures.js";

function runBun(args: string[], input: string): Promise<{ status: number; output: string }> {
	return new Promise((resolve, reject) => {
		const child = execFile("bun", args, { timeout: 4500 }, (error, stdout, stderr) => {
			const status = error ? error.code : 0;
			if (typeof status !== "number") return reject(error);
			resolve({ status, output: stdout + stderr });
		});
		child.stdin?.on("error", reject).end(input);
	});
}

const lint = [
	"lint",
	"--no-script",
	"--type-aware",
	"--deny-warnings",
	"--stdin",
	"--stdin-filename=test/fixture.ts",
	"--format=unix",
];

describe("Bun tooling", () => {
	for (const [group, fixtures] of Object.entries(parityFixtures)) {
		it(`#given ${group} violations #when lint runs #then each line triggers its mapped rule`, async () => {
			// given
			const input = fixtures.map(([, , snippet]) => snippet).join("\n");

			// when
			const { status, output } = await runBun(lint, input);

			// then
			expect(status, output).toBe(1);
			const diagnostics = output.split("\n");
			for (const [index, [original, rule, snippet]] of fixtures.entries()) {
				const line = `test/fixture.ts:${index + 1}:`;
				const found = diagnostics.some((entry) => entry.startsWith(line) && entry.includes(`[Error/${rule}]`));
				expect(found, `${original} → ${rule}: ${snippet}\n${output}`).toBe(true);
			}
		});
	}

	// Syntax errors abort the remaining lint passes, so isolate each parser fixture.
	it.each([
		["noDuplicateClassMembers", "export class C {a(){} a(){}}", "already been declared"],
		["noDuplicateParameters", "export function f(n:number,n:number){return n;}", "already been declared"],
		["noNonoctalDecimalEscape", String.raw`export const a = "\8";`, "Invalid escape sequence"],
		["noOctalEscape", String.raw`export const a = "\123";`, "octal escape"],
		["noWith", "with ({}) {}", "'with' statements are not allowed"],
	])("#given %s #when Bun parses the input #then syntax is rejected", async (_name, input, message) => {
		// given / when
		const { status, output } = await runBun(lint, input);

		// then
		expect(status, output).toBe(1);
		expect(output).toContain(message);
	});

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
				let i: number;
				for (i = 0; i < stat["size"]; i += 1) count += 1;
				return /\x00/.test(String(count));
			}
		`;

		// when
		const result = await runBun(lint, input);

		// then
		expect(result.status, result.output).toBe(0);
	});

	it("#given valid nearby syntax #when project rules run #then nested scopes and typed declarations pass", async () => {
		// given
		const input = `
			import * as path from "node:path";
			export const file = path.basename("a/b");
			export const lookup = (path: Record<string, number>, key: string) => path[key];
			export class Example {
				value = 1;
				static read() { return function(this: Example) { return this.value; }; }
				get name() { return "example"; }
			}
			export function run(values: string[]): void {
				const valid = (s: string) => "OK" === s.toUpperCase();
				for (const value of values.flatMap(s => [s.trim()])) {
					if (!valid(value)) continue;
					console.log(value);
				}
			}
		`;

		// when
		const result = await runBun(lint, input);

		// then
		expect(result.status, result.output).toBe(0);
	});

	it("#given invalid syntax #when formatting #then Bun refuses to format with errors", async () => {
		// given
		const input = "const = 1;";

		// when
		const result = await runBun(["fmt", "--no-script", "--stdin-filepath=test/fixture.ts"], input);

		// then
		expect(result.status).toBe(2);
		expect(result.output).toContain("Unexpected token");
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

	it("#given a three-column tab #when a line crosses column 120 #then only the longer array wraps", async () => {
		// given
		const fits = `return ["${"x".repeat(100)}", "b"];`;
		const wraps = `return ["${"x".repeat(101)}", "b"];`;
		const input = `function a(){${fits}}\nfunction b(){${wraps}}`;

		// when
		const { status, output } = await runBun(["fmt", "--no-script", "--stdin-filepath=test/fixture.ts"], input);

		// then
		expect(status, output).toBe(0);
		expect(fits).toHaveLength(117);
		expect(output).toContain(`\n\t${fits}\n`);
		expect(output).toContain(`\n\treturn [\n\t\t"${"x".repeat(101)}",`);
	});
});
