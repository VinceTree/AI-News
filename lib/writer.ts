// The Sites proxy consumes its own authorization header. On a public site an
// anonymous request also has no visitor ID. Require separate proof on the write path.
export async function writerAllowed(req: Request, verifier?: string) {
  if (
    req.headers.get("X-Brief-Writer") !== "1" ||
    ["origin", "sec-fetch-site", "oai-authenticated-user-id"].some((h) => req.headers.has(h))
  )
    return false;
  const host = new URL(req.url).hostname;
  if (!verifier && ["localhost", "127.0.0.1"].includes(host)) return true;
  const proof = req.headers.get("X-Brief-Proof") || "";
  if (!verifier || !(/^[a-f0-9]{64}$/.test(proof) && /^[a-f0-9]{64}$/.test(verifier))) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof)));
  let diff = 0;
  for (let i = 0; i < digest.length; i++)
    diff |= digest[i] ^ parseInt(verifier.slice(2 * i, 2 * i + 2), 16);
  return diff === 0;
}
