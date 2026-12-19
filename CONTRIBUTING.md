# Contributing to pi-rules

Keep changes small, targeted, and tested.

Before opening a PR:

```bash
bun install --frozen-lockfile # Bun 1.5.0
bun run check               # tsc, Bun lint/format and tooling tests
bun run lint:fix            # optional: apply Bun lint fixes and format
bun run test                # unit tests
bun run test:integration    # integration tests
npm pack --dry-run          # release sanity
```

`npm ci && npm test` remains the consumer smoke (extension hosts install with npm).

Keep `package-lock.json` and `bun.lock` in sync. After `npm install <pkg>@<version>`, run `bun install --lockfile-only` and include both lockfiles. Compare the resolved versions and integrity values, not the physical nesting: npm and Bun can hoist dependencies differently. In particular, pi-coding-agent 1.10.0 pins `typebox` 1.3.27 while the test harness uses 1.4.10. Do not force them together or narrow the pi peer ranges to the test versions.

### Lint and format contract

Bun reads `.oxlintrc.json` and `.oxfmtrc.json` directly. Run `bun lint --no-script --doctor` to list native and project checks. No separate linter or formatter is required.

`test/lint-fixtures.ts` maps the former recommended checks for `src/**/*.ts` and `test/**/*.ts` to Bun diagnostics. The contract checks both the rule ID and the offending line, not just a nonzero exit. Syntax errors run separately because a parse failure can suppress other diagnostics. TypeScript also checks missing getter returns and fallthrough; the project rule catches bare `return` in getters.

Keep the four explicit errors (non-null assertions, value imports used only as types, unnecessary `let`, explicit `any`) and four exceptions (bare Node imports, literal bracket keys, control-character regexes, empty interfaces). When changing a project rule, add a failing snippet and a nearby valid case. `bun run check` runs the contract; `npm test` remains Node-only.

If you change rule discovery, precedence, injection format, or TUI behavior, also update `README.md` and add tests.

Tests follow `#given X #when Y #then Z` naming with `// given / // when / // then` body comments.

NO `any` in production code. Use `unknown` and narrowing.

This package is a pi coding-agent extension. Behavior that belongs in pi core (`@earendil-works/pi-coding-agent`) should be proposed there instead.
