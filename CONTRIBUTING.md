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

Keep `package-lock.json` and `bun.lock` in sync. After `npm install <pkg>@<version>`, run `bun install --lockfile-only` and include both lockfiles. Bun reads `.oxlintrc.json` and `.oxfmtrc.json` directly. Run `bun lint --no-script --doctor` to check native and project rules.

If you change rule discovery, precedence, injection format, or TUI behavior, also update `README.md` and add tests.

Tests follow `#given X #when Y #then Z` naming with `// given / // when / // then` body comments.

NO `any` in production code. Use `unknown` and narrowing.

This package is a pi coding-agent extension. Behavior that belongs in pi core (`@earendil-works/pi-coding-agent`) should be proposed there instead.
