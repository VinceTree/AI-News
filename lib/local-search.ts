import { Tokenizer } from "@huggingface/tokenizers";
import { makeEncoder } from "./search-model";
async function resource(file: string) {
  const res = await fetch("/bekko-v1/" + file, {
    cache: "force-cache",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error("model unavailable");
  return res;
}
async function prepare() {
  const data = await (await resource("tokenizer.json")).json();
  if (!data || typeof data !== "object") throw Error("invalid tokenizer");
  const tokenizer = new Tokenizer(data, {});
  return makeEncoder(
    (s) => tokenizer.encode(s, { add_special_tokens: false }).ids,
    async (n) => (await resource(n + ".bin")).arrayBuffer(),
  );
}
let current: ReturnType<typeof prepare> | undefined;
export async function embed(q: string) {
  if (!current)
    current = prepare().catch((err) => {
      current = undefined;
      throw err;
    });
  return (await current)(q);
}
