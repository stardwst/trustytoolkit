/**
 * The backend, for work a browser can't do. Everything outside `/api` is a static file, which
 * Cloudflare serves without running this (see wrangler.jsonc).
 */
export default {
  fetch(request: Request): Response {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/health") return Response.json({ status: "ok" })
    return Response.json({ error: "Not found" }, { status: 404 })
  },
}
