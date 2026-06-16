import { getDirectus } from "@/lib/directus";

export async function GET() {
  const data = await getDirectus(
    "/items/Personnel?limit=5&fields=*,Rank.*,Unit.*,Education.*,Education.jhs_certificate.*,Postings.*,Courses.*,Military_Courses.*,Peace_support.*,Seminars_and_Conferences.*,Birth_Cert.*,Passport_Picture.*"
  );

  return Response.json(data);
}
