# Coding Style

Good code lets a reader find a behavior, understand it, and change it without
learning the whole system first. Start with the domain: group files by what they
do, keep a function beside the types that describe it, and place its `*.spec.ts`
beside the source. Add a shallow folder when it makes a domain boundary easier to
see. `utils` is only for what several packages share, in files named after what
they do.

Give each function one job. Rules and transformations should be pure whenever
possible; files, network calls, storage, and other effects belong at the edges.
Validate outside data there, and make failures explicit. Early returns keep the
main path visible, while a new function is often clearer than another level of
nesting.

In the UI, a tool composes components from `design-system`. When one is missing or
looks wrong, change it there, so that every tool gets it. Text comes from messages,
never from a component. Keep `.astro` files thin: they arrange a page, while
decisions live in `.ts` and `.tsx` files, where a spec can reach them. Work that
takes long, such as converting a file, stays out of components and off the main
thread.

Prefer `const` and treat values as immutable. Derive a new value instead of
changing one that other code may hold. Use short, single-word names such as
`file` or `result` when the context makes them clear, and longer names when it
doesn't. Precise TypeScript types should make inputs, outputs, and errors easy
to follow without a trail of casts.

Tests should read like accounts of behavior. Use `*.spec.ts` for colocated specs
and `*.e2e.ts` for Playwright tests in `app/e2e`. Use `describe` to name the
subject, `context` to show the situation, as in "when a file is too big", and `it`
to state its observable result. Packages import the three from
`@trustytoolkit/utils/test`, and E2E tests from `./test.ts`. Use fixtures for
stable examples and mock as little as possible. When a test needs an HTTP API, use
MSW; exercise real functions and boundaries instead of mocking `fetch` or internal
calls. If a build changes what people receive, test the built site too.

WebKit is the slowest browser on GitHub. Pass `anyScreen` from `./test.ts` to an E2E test about a file, a
request or a missing part of the browser, and it runs in WebKit once and not twice. A test about how the
page looks or is touched needs both screens. To check the name of a download that has a space, read the
link's `download` attribute: WebKit on GitHub's Linux saves the space as an underscore, and
`suggestedFilename()` returns that.

Keep an npm script to one short command. Anything longer is a `.mts` file in
`devscripts/`, which Node.js runs as it is.

Apply this style to new code and improve existing code as you touch it. Run the
relevant project checks before handing off a change, and say which checks could
not run.
