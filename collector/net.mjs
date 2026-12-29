import { lookup } from "node:dns/promises";
import { Agent, ProxyAgent, fetch } from "undici";
import ipaddr from "ipaddr.js";
export function clean(value, base) {
  try {
    if (typeof value !== "string" || !value.trim() || value.length > 1800) return "";
    const u = new URL(value, base);
    if (
      !["https:", "http:"].includes(u.protocol) ||
      u.port ||
      u.username ||
      u.password ||
      !u.hostname.includes(".") ||
      u.hostname.endsWith(".local") ||
      u.hostname.endsWith(".internal") ||
      ipaddr.isValid(u.hostname)
    )
      return "";
    u.protocol = "https:";
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) {
      if (/^(?:utm_.+|fbclid|gclid|ref|mc_[ce]id)$/i.test(k)) u.searchParams.delete(k);
      if (/(?:token|signature|password|secret|api[_-]?key|^key$|^auth$)/i.test(k)) return "";
    }
    return u.href.length <= 1500 ? u.href : "";
  } catch {
    return "";
  }
}
export const key = (url) => clean(url).replace(/\/(?:index\.html?)?(?=\?|$)/i, "");
export const host = (url) => new URL(url).hostname.replace(/^www\./, "");
export async function addresses(name) {
  const ips = await lookup(name, { all: true, verbatim: false });
  if (!ips.length || ips.some((ip) => ipaddr.process(ip.address).range() !== "unicast"))
    throw Error("nonpublic-address");
  return ips;
}
// Resolve and check the actual connection targets, including each redirect.
const agent = new Agent({
  connect: {
    lookup(name, opt, done) {
      addresses(name).then(
        (ips) => (opt.all ? done(null, ips) : done(null, ips[0].address, ips[0].family)),
        (err) => done(err),
      );
    },
  },
  connections: 2,
  headersTimeout: 12000,
  bodyTimeout: 12000,
});
const proxy =
  !process.env.GITHUB_ACTIONS && process.env.HTTPS_PROXY
    ? new ProxyAgent(process.env.HTTPS_PROXY)
    : null;
export const close = () => Promise.all([agent.destroy(), proxy?.destroy()]);
const pending = new Map();
export function get(url) {
  const k = clean(url);
  if (!pending.has(k)) {
    if (pending.size >= 24) pending.delete(pending.keys().next().value);
    pending.set(k, read(k));
  }
  return pending.get(k);
}
async function read(url) {
  const signal = AbortSignal.timeout(12500);
  for (let redirect = 0; redirect < 5; redirect++) {
    if (!url) throw Error("invalid-url");
    if (proxy) await addresses(new URL(url).hostname);
    const res = await fetch(url, {
      dispatcher: proxy || agent,
      signal,
      redirect: "manual",
      headers: {
        "User-Agent": "ZhixinAI-Reader/1.0 (+https://github.com/VinceTree/AI-News)",
        Accept:
          "application/rss+xml,application/atom+xml,application/feed+json,application/json,application/xml,text/xml,text/html,text/plain,*/*;q=0.3",
      },
    });
    if (!res.ok) {
      await res.body?.cancel();
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) {
        url = clean(next, url);
        continue;
      }
      throw Error("HTTP-" + res.status);
    }
    if (!res.body || /^(image|video|audio)\//.test(res.headers.get("content-type") || "")) {
      await res.body?.cancel();
      throw Error("unsupported");
    }
    const parts = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.byteLength;
      if (size > 5200000) throw Error("too-large");
      parts.push(chunk);
    }
    return {
      url,
      headers: new Headers(res.headers),
      status: res.status,
      body: Buffer.concat(parts).toString("utf8"),
    };
  }
  throw Error("redirect-limit");
}
