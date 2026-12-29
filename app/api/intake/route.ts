import { intake } from "../../../lib/intake";
import { yesterday } from "../../../lib/daily";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const data = await intake(p.get("day") ?? yesterday(), p.get("part"));
  return Response.json(data, {
    status: "reason" in data && data.reason === "invalid-query" ? 400 : 200,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
