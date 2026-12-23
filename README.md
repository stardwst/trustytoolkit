# Trusty Toolkit

Free, open source tools for files and everyday tasks, at
[trustytoolkit.com](https://trustytoolkit.com). They run in the browser where they can, so files
stay on people's devices.

## Development

You need Node.js 26 and pnpm.

```sh
pnpm install
pnpm dev
```

`pnpm check` runs the format, lint, type and spec checks. `pnpm build` builds the site, and
`pnpm test:e2e` tests that build in a browser. [CONTRIBUTING.md](CONTRIBUTING.md) says how to send a
change, and [dev-docs/tools.md](dev-docs/tools.md) how to add a tool.

## License

Trusty Toolkit is under the [GNU Affero General Public License, version 3 only](LICENSE).

It comes with software and fonts by other people, under licenses of their own. The site names all of
them at [/licenses](https://trustytoolkit.com/licenses). That page is made from the installed
packages and from [app/src/notices](app/src/notices), and the build fails if a package has no
notice there. [What that check can't see](dev-docs/tools.md#other-peoples-software) is up to us.
