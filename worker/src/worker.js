/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run "npm run dev" in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run "npm run deploy" to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */


const ALLOWED_ORIGIN = "*"; // https://blybelle.github.io/blythe-and-dwayne/ or "*" while testing locally

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = corsHeaders(request.headers.get("Origin"));

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    // 1. Lightweight list (client filters as user types)
    if (url.pathname === "/api/guests-lookup" && request.method === "GET") {
      const { results } = await env.DB
        .prepare("SELECT guest_id, first_name, last_name, group_id FROM guest ORDER BY last_name, first_name")
        .all();
      return Response.json({ guests: results }, { headers });
    }

    // 2. Full group details after clicking a name
    if (url.pathname === "/api/group" && request.method === "GET") {
      const groupId = url.searchParams.get("groupId");
      if (!groupId) {
        return Response.json({ error: "groupId required" }, { status: 400, headers });
      }
      const { results } = await env.DB
        .prepare(
          `SELECT guest_id, first_name, last_name, group_id,
                  attending_roce, attending_nuptial, attending_reception,
                  dietary, allergens
           FROM guest WHERE group_id = ?1 ORDER BY guest_id`
        )
        .bind(groupId)
        .all();
      return Response.json({ members: results }, { headers });
    }

    // 3. Save RSVP selections + dietary/allergens for selected guests
    if (url.pathname === "/api/rsvp" && request.method === "POST") {
      const body = await request.json();
      const updates = Array.isArray(body?.updates) ? body.updates : [];

      const stmts = updates.map((u) =>
        env.DB
          .prepare(
            `UPDATE guest
             SET attending_roce = ?1,
                 attending_nuptial = ?2,
                 attending_reception = ?3,
                 dietary = ?4,
                 allergens = ?5
             WHERE guest_id = ?6`
          )
          .bind(
            u.roce ? 1 : 0,
            u.nuptial ? 1 : 0,
            u.reception ? 1 : 0,
            u.selected ? String(u.dietary || "").trim() : null,
            u.selected ? String(u.allergens || "").trim() : null,
            u.guest_id
          )
      );

      if (stmts.length > 0) {
        await env.DB.batch(stmts);
      }
      return Response.json({ ok: true, updated: stmts.length }, { headers });
    }

    return Response.json({ error: "Not found" }, { status: 404, headers });
  },
};