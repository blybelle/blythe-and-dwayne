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
        if (url.pathname === "/api/fetch-names" && request.method === "GET") {
            const char = url.searchParams.get("char");
            try {
                const { results } = await env.DB
                    .prepare("SELECT DISTINCT last_name FROM guests WHERE lower(last_name) LIKE ? ORDER BY last_name LIMIT 3")
                    .bind(`${char}%`).all();
                return Response.json({names: results}, {headers});

            } catch (error) {
                console.error("Database error:", error.message);
                return Response.json({error: "Database query failed"}, {status: 500, headers});
            }
        }


        // 2. Full group details after clicking a name
        if (url.pathname === "/api/rsvp-group-details" && request.method === "GET") {
            const lastName = url.searchParams.get("lastName");
            const code = url.searchParams.get("code");

            if (!code || !code.trim()) {
                return Response.json({ error: "RSVP code required" }, { status: 400, headers });
            }
            
            try {
                const { results } = await env.DB
                .prepare(
                    `SELECT g.guest_id, g.first_name, g.last_name,
                        MAX(CASE e.event WHEN 'Roce' THEN r.response END) AS roce,
                        MAX(CASE e.event WHEN 'Nuptial' THEN r.response END) AS nuptial,
                        MAX(CASE e.event WHEN 'Reception' THEN r.response END) AS reception,
                        g.dietary,
                        g.allergen
                    FROM household h
                        INNER JOIN guests g ON h.household_id = g.household_id
                        LEFT JOIN rsvps r ON g.guest_id = r.guest_id
                        LEFT JOIN events e ON r.event_id = e.event_id
                    WHERE h.rsvp_code = ?2
                        AND EXISTS (
  							SELECT 1
                            FROM guests g2
  							WHERE g2.household_id = h.household_id 
                              AND g2.last_name = ?1
                        )
                    GROUP BY g.guest_id`
                ).bind(lastName, code).all();
                return Response.json({ guests: results }, { headers });
            } catch (error) {
                console.error("Database error:", error.message);
                return Response.json({error: "Database query failed"}, {status: 500, headers});
            }
            
        }


        // 3. Save RSVP selections + dietary/allergens
        if (url.pathname === "/api/rsvp" && request.method === "POST") {

            const body = await request.json();
            const updates = Array.isArray(body?.updates) ? body.updates : [];

            if (updates.length === 0) {
                return Response.json(
                    { error: "No RSVP responses provided" },
                    { status: 400, headers }
                );
            }

            const stmts = [];
            const events = ["roce", "nuptial", "reception"];

            for (const guest of updates) {
                // Save attendance for each event
                for (const event of events) {
                    stmts.push(env.DB.prepare(`
                        INSERT INTO rsvps (guest_id, event_id, response)
                        SELECT ?1, e.event_id, ?3
                        FROM events AS e
                        WHERE e.slug = ?2
                        ON CONFLICT (guest_id, event_id)
                        DO UPDATE SET response = excluded.response
                        `).bind(guest.guest_id, event, guest[event])
                    );
                }

                // Save dietary requirements and allergens
                // allergens = ?5,
                        // JSON.stringify(guest.allergens || [])
                stmts.push(env.DB.prepare(`
                    UPDATE guests
                    SET first_name = ?2,
                        last_name = ?3, 
                        dietary = ?4,
                        allergen = ?5
                    WHERE guest_id = ?1
                    `).bind(
                        guest.guest_id,
                        guest.first_name,
                        guest.last_name,
                        String(guest.dietary ?? "").trim() || null,
                        Array.isArray(guest.allergens) && guest.allergens.length > 0 ? JSON.stringify([...guest.allergens].sort((a, b) => a.localeCompare(b))) : null
                ));
            }

            await env.DB.batch(stmts);
            return Response.json({ok: true, updated: updates.length}, { headers });
        }


        return Response.json({ error: "Not found" }, { status: 404, headers });
    },
};