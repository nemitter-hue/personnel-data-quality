const DIRECTUS_URL = process.env.DIRECTUS_URL;
const DIRECTUS_TOKEN = process.env.DIRECTUS_TOKEN;

export async function getDirectus(path: string) {
  if (!DIRECTUS_URL || !DIRECTUS_TOKEN) {
    throw new Error("Missing DIRECTUS_URL or DIRECTUS_TOKEN");
  }

  const res = await fetch(`${DIRECTUS_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${DIRECTUS_TOKEN}`,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Directus error ${res.status}: ${text}`);
  }

  return res.json();
}
