import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { auth } from "./auth";

const http = httpRouter();

auth.addHttpRoutes(http);

// OpenClaw webhook endpoint (hook -> Convex)
// Requires Bearer token matching OPENCLAW_HOOK_TOKEN env var
http.route({
	path: "/openclaw/event",
	method: "POST",
	handler: httpAction(async (ctx, request) => {
		const expectedToken = process.env.OPENCLAW_HOOK_TOKEN;
		if (expectedToken) {
			const authHeader = request.headers.get("Authorization");
			const token = authHeader?.replace(/^Bearer\s+/i, "");
			if (token !== expectedToken) {
				return new Response(JSON.stringify({ error: "Unauthorized" }), {
					status: 401,
					headers: { "Content-Type": "application/json" },
				});
			}
		}

		const body = await request.json();
		await ctx.runMutation(internal.openclaw.receiveAgentEvent, body);
		return new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	}),
});

// Allowed origins for CORS (set ALLOWED_ORIGINS env var, comma-separated)
function getAllowedOrigin(request: Request): string | null {
	const allowedRaw = process.env.ALLOWED_ORIGINS || "";
	const allowed = allowedRaw.split(",").map((o) => o.trim()).filter(Boolean);
	const origin = request.headers.get("Origin");

	// If no allowlist configured, deny CORS (return null)
	if (allowed.length === 0) return null;
	if (origin && allowed.includes(origin)) return origin;
	return null;
}

// Proxy: dispatch task to OpenClaw agent (frontend -> Convex -> OpenClaw, avoids CORS)
http.route({
	path: "/openclaw/dispatch",
	method: "POST",
	handler: httpAction(async (_ctx, request) => {
		const origin = getAllowedOrigin(request);
		const corsHeaders: Record<string, string> = {
			"Access-Control-Allow-Methods": "POST, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
		};
		if (origin) corsHeaders["Access-Control-Allow-Origin"] = origin;

		const body = await request.json();
		const openclawUrl = process.env.OPENCLAW_URL;
		const openclawToken = process.env.OPENCLAW_HOOK_TOKEN;

		if (!openclawUrl || !openclawToken) {
			return new Response(
				JSON.stringify({ error: "OpenClaw not configured" }),
				{ status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
			);
		}

		try {
			const res = await fetch(`${openclawUrl}/hooks/agent`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"Authorization": `Bearer ${openclawToken}`,
				},
				body: JSON.stringify(body),
			});

			const data = await res.text();
			return new Response(data, {
				status: res.status,
				headers: { "Content-Type": "application/json", ...corsHeaders },
			});
		} catch (err) {
			return new Response(
				JSON.stringify({ error: "Failed to reach OpenClaw" }),
				{ status: 502, headers: { "Content-Type": "application/json", ...corsHeaders } }
			);
		}
	}),
});

// CORS preflight for dispatch
http.route({
	path: "/openclaw/dispatch",
	method: "OPTIONS",
	handler: httpAction(async (_, request) => {
		const origin = getAllowedOrigin(request);
		const headers: Record<string, string> = {
			"Access-Control-Allow-Methods": "POST, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
		};
		if (origin) headers["Access-Control-Allow-Origin"] = origin;

		return new Response(null, { status: 204, headers });
	}),
});

export default http;
