/* When a chat app fetches a letter's link to make its preview, point the preview
 * picture at that letter's own envelope (/preview/<id>.jpg). People who open the
 * link are not touched, and if this ever fails Netlify serves the page as it is.
 */
const APPS = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|pinterest|skypeuripreview|viber|snapchat|applebot|google-pagerenderer|googlemessages|bot\b|preview/i;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

export default async (request, context) => {
  if (!APPS.test(request.headers.get("user-agent") || "")) return undefined;
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") || "").match(UUID)?.[0].toLowerCase();
  if (!id) return undefined;
  const page = await context.next();
  if (page.status !== 200) return page;
  const html = (await page.text())
    .replaceAll(/https:\/\/[^"]*\/assets\/ui\/link-letter-2\.jpg/g, `${url.origin}/preview/${id}.jpg`)
    .replaceAll("The front of a peach envelope with an old stamp, addressed: For you", "The front of a sealed envelope, addressed by hand");
  const headers = new Headers(page.headers);
  for (const name of ["content-length", "content-encoding", "etag"]) headers.delete(name);
  headers.set("cache-control", "private, no-store"); // one letter's page is never kept for another
  return new Response(html, { status: 200, headers });
};

export const config = { path: ["/view.html", "/view"], onError: "bypass" };
