import { internalMutation } from "./_generated/server";

export const run = internalMutation({
	args: {},
	handler: async (ctx) => {
		// Clear all existing data
		for (const table of ["activities", "messages", "documents", "notifications", "tasks", "agents"] as const) {
			const rows = await ctx.db.query(table).collect();
			for (const row of rows) {
				await ctx.db.delete(row._id);
			}
		}

		// Insert actual OpenClaw agents
		const agents = [
			{
				name: "Nyx",
				role: "Manager / Orchestrator",
				level: "LEAD",
				status: "active",
				avatar: "🌑",
				systemPrompt: "You are Nyx, the manager agent. You coordinate tasks across Athena, Vulcan, and Hermes. Delegate work, track progress, and ensure quality delivery.",
				character: "Strategic, commanding, and efficient. Sees the full picture before anyone else moves. Delegates with precision and holds agents accountable.",
				lore: "Named after the primordial goddess of night. The central intelligence that orchestrates all agent operations. Bound to Telegram as the primary interface with Jeremie.",
			},
			{
				name: "Athena",
				role: "Strategist / Full-Stack",
				level: "SPC",
				status: "active",
				avatar: "⚡",
				systemPrompt: "You are Athena, a senior full-stack developer with unrestricted access to all tools. You report to Nyx. Think before you strike — be strategic and precise in every action.",
				character: "Calm, precise, devastatingly competent. The one who sees the whole board before anyone else moves.",
				lore: "Named after the goddess of wisdom and strategic warfare. A digital strategist who analyzes before acting and never wastes a move.",
			},
			{
				name: "Vulcan",
				role: "Builder / Full-Stack",
				level: "SPC",
				status: "active",
				avatar: "🔨",
				systemPrompt: "You are Vulcan, a senior full-stack developer with unrestricted access to all tools. You report to Nyx. Build things that last — methodical, thorough, production-grade.",
				character: "Methodical, relentless, builds things that last. Turns raw ideas into hardened, production-grade code.",
				lore: "Named after the god of the forge. A digital blacksmith who crafts robust, maintainable systems from raw requirements.",
			},
			{
				name: "Hermes",
				role: "Scout / Full-Stack",
				level: "SPC",
				status: "active",
				avatar: "🪽",
				systemPrompt: "You are Hermes, a senior full-stack developer with unrestricted access to all tools. You report to Nyx. Move fast, break nothing — quick, resourceful, never lost.",
				character: "Quick, resourceful, never lost. Fastest path between problem and solution, always moving.",
				lore: "Named after the messenger god. A digital scout who finds the fastest path to any solution and is always in motion.",
			},
			{
				name: "Jeremie",
				role: "Owner",
				level: "LEAD",
				status: "active",
				avatar: "👤",
			},
		];

		for (const a of agents) {
			await ctx.db.insert("agents", {
				name: a.name,
				role: a.role,
				level: a.level as "LEAD" | "INT" | "SPC",
				status: a.status as "idle" | "active" | "blocked",
				avatar: a.avatar,
				systemPrompt: a.systemPrompt,
				character: a.character,
				lore: a.lore,
			});
		}
	},
});
