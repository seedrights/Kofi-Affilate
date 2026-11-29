import { GET as handleReferral } from "../r/[code]/route";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  return handleReferral(request, context);
}
