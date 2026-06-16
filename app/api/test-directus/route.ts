import { getDirectus } from "@/lib/directus";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    const data = await getDirectus(
      "/items/Personnel?limit=5&fields=id,Name,Service_Number,Phone,Email"
    );

    return Response.json({
      ok: true,
      count: data.data?.length ?? 0,
      data: data.data,
    });
  } catch (error: any) {
    return Response.json(
      {
        ok: false,
        message: error.message,
      },
      { status: 500 }
    );
  }
}
