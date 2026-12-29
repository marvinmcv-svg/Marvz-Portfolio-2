/* Cloudflare Pages Function · /api/admin/gh/*
   Passes the admin page's requests to the GitHub API for this one repository, adding
   ADMIN_GITHUB_TOKEN on the server. Only a signed-in admin gets through, and only the calls
   the page makes to publish: it can change the project list, the /projects/ page and the
   thumbnails, never the site's code. */
import { json, signedIn, sameOrigin } from "../../../_lib/admin-auth.js";

const REPO = "/repos/marvinmcv-svg/marvz-portfolio-2";
const MAX_BODY = 12 * 1024 * 1024;
const SHA = "[0-9a-f]{40}";
const READ = [
  /^$/,
  /^git\/ref\/heads\/[\w.%-]+$/,
  /^contents\/(content\.js|projects\/index\.html)$/,
  new RegExp(`^git\\/(commits|trees)\\/${SHA}$`),
];
const FILES = /^(content\.js|projects\/index\.html|assets\/work\/[a-z0-9]+(-[a-z0-9]+)*\.webp)$/;
const isSha = (s) => typeof s === "string" && new RegExp(`^${SHA}$`).test(s);

// Rebuilds the body from the fields the page uses, or returns null when the call isn't allowed.
export function writeBody(method, path, b) {
  if (!b || typeof b !== "object") return null;
  if (method === "POST" && path === "git/blobs") {
    return typeof b.content === "string" && b.encoding === "base64" ? { content: b.content, encoding: "base64" } : null;
  }
  if (method === "POST" && path === "git/trees") {
    if (!isSha(b.base_tree) || !Array.isArray(b.tree) || !b.tree.length) return null;
    const tree = [];
    for (const t of b.tree) {
      if (!t || !FILES.test(t.path)) return null;
      const entry = { path: t.path, mode: "100644", type: "blob" };
      if (typeof t.content === "string") entry.content = t.content;
      else if (isSha(t.sha) || (t.sha === null && t.path.startsWith("assets/work/"))) entry.sha = t.sha;
      else return null;
      tree.push(entry);
    }
    return { base_tree: b.base_tree, tree };
  }
  if (method === "POST" && path === "git/commits") {
    if (!isSha(b.tree) || !Array.isArray(b.parents) || b.parents.length !== 1 || !isSha(b.parents[0])) return null;
    return { message: String(b.message || "Update portfolio from admin").slice(0, 500), tree: b.tree, parents: b.parents };
  }
  if (method === "PATCH" && /^git\/refs\/heads\/[\w.%-]+$/.test(path)) return isSha(b.sha) ? { sha: b.sha, force: false } : null;
  return null;
}

export async function onRequest({ request, env }) {
  const { method } = request;
  if (!(await signedIn(request, env))) return json({ error: "signed_out", message: "Your sign-in has expired." }, 401);

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/admin\/gh\/?/, "");
  let query = "", body;
  if (method === "GET") {
    if (!READ.some((r) => r.test(path))) return json({ message: "Not allowed" }, 403);
    const ref = url.searchParams.get("ref");
    if (ref !== null) { if (!isSha(ref)) return json({ message: "Not allowed" }, 403); query = `?ref=${ref}`; }
    else if (url.searchParams.get("recursive") === "1") query = "?recursive=1";
  } else {
    if (!sameOrigin(request)) return json({ message: "Not allowed" }, 403);
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ message: "That image is too large" }, 413);
    try { body = writeBody(method, path, JSON.parse(raw)); } catch (e) { body = null; }
    if (!body) return json({ message: "Not allowed" }, 403);
  }

  const raw = request.headers.get("accept") === "application/vnd.github.raw+json";
  const call = (p, init = {}) => fetch(`https://api.github.com${REPO}${p}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env.ADMIN_GITHUB_TOKEN}`,
      accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "marvz-admin",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });

  try {
    if (method === "PATCH") { // only the branch the site is published from
      const repo = await call("");
      const branch = repo.ok ? (await repo.json()).default_branch : null;
      if (!branch || path !== `git/refs/heads/${encodeURIComponent(branch)}`) return json({ message: "Not allowed" }, 403);
    }
    const r = await call(`${path ? "/" + path : ""}${query}`, body ? { method, body: JSON.stringify(body) } : {});
    // A GitHub 401 is about the stored token, not about who is signed in here.
    if (r.status === 401) return json({ message: "GitHub refused the stored token. Renew ADMIN_GITHUB_TOKEN in Cloudflare." }, 502);
    // Always plain text for raw files: repository HTML must never open as a page on this address.
    return new Response(r.body, { status: r.status, headers: { "content-type": raw ? "text/plain; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  } catch (e) {
    return json({ message: "GitHub didn't answer. Try again in a minute." }, 502);
  }
}
