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
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN, // origin || ALLOWED_ORIGIN
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Vary": "Origin",
    };
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const headers = corsHeaders(request.headers.get("Origin"));
        
        if (url.pathname === "/api/debug") {
            return Response.json({
                worker: "running",
                dbBinding: !!env.DB
            }, { headers });
        }


        if (request.method === "OPTIONS") {
            return new Response(null, { status: 204, headers });
        }
        
        if (url.pathname === "/api/test") {
            return Response.json({
                worker: "running",
                database: env.DB ? "connected" : "missing"
            }, { headers });
        }


        // 1. Lightweight list (client filters as user types)
        if (url.pathname === "/api/guests-lookup" && request.method === "GET") {
            try {
                const { results } = await env.DB
                    .prepare("SELECT first_name || ' ' || last_name as name, household_id FROM guests ORDER BY first_name || ' ' || last_name")
                    .all();
                return Response.json({guests: results}, {headers});

            } catch (error) {
                console.error("Database error:", error.message);
                return Response.json({error: "Database query failed"}, {status: 500, headers});
            }
        }


        // 2. Full group details after clicking a name
        if (url.pathname === "/api/group" && request.method === "GET") {
            const groupId = url.searchParams.get("groupId");
            if (!groupId) {
                return Response.json({ error: "groupId required" }, { status: 400, headers });
            }
            const { results } = await env.DB
                .prepare(
                    `SELECT g.guest_id, g.first_name, g.last_name, e.event, r.response, g.dietary
                     FROM guests g inner join rsvps r on g.guest_id = r.guest_id inner join events e on e.event_id = r.event_id
                     WHERE g.household_id = ?1
                     ORDER BY g.guest_id`
                )
                .bind(groupId)
                .all();
            return Response.json({ members: results }, { headers });
        }

        // // 3. Save RSVP selections + dietary/allergens for selected guests
        // if (url.pathname === "/api/rsvp" && request.method === "POST") {
        //     const body = await request.json();
        //     const updates = Array.isArray(body?.updates) ? body.updates : [];

        //     const stmts = updates.map((u) =>
        //         env.DB
        //             .prepare(
        //                 `UPDATE rsvp
        //                 SET event_id = 1, // roce
        //                 response = ?2
        //                 WHERE guest_id = ?1
        //                 ;

        //                 UPDATE rsvp
        //                 SET event_id = 2, // nuptial
        //                 response = ?3
        //                 WHERE guest_id = ?1
        //                 ;
                        
        //                 UPDATE rsvp
        //                 SET event_id = 3, // reception
        //                 response = ?4
        //                 WHERE guest_id = ?1
        //                 ;

        //                 UPDATE guests
        //                 SET dietary = ?5
        //                 WHERE guest_id = ?1
        //                 ;`
        //             )
        //             .bind(
        //                 u.guest_id,
        //                 u.roce ? 'no' : 'yes',
        //                 u.nuptial ? 'no' : 'yes',
        //                 u.reception ? 'no' : 'yes',
        //                 u.selected ? String(u.dietary || "").trim() : null
        //             )
        //     );

        //     if (stmts.length > 0) {
        //         await env.DB.batch(stmts);
        //     }
        //     return Response.json({ ok: true, updated: stmts.length }, { headers });
        // }

        return Response.json({ error: "Not found" }, { status: 404, headers });
    },
};