import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireTenantId } from "./tenant";

const SYSTEM_AGENT_NAME = "OpenClaw";

function formatDuration(ms: number): string {
	const seconds = Math.floor(ms / 1000);
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);

	if (hours > 0) {
		const remainingMinutes = minutes % 60;
		return `${hours}h ${remainingMinutes}m`;
	}
	if (minutes > 0) {
		const remainingSeconds = seconds % 60;
		return `${minutes}m ${remainingSeconds}s`;
	}
	return `${seconds}s`;
}

export const receiveAgentEvent = mutation({
	args: {
		runId: v.string(),
		action: v.string(),
		sessionKey: v.optional(v.string()),
		agentId: v.optional(v.string()),
		timestamp: v.optional(v.string()),
		error: v.optional(v.string()),
		prompt: v.optional(v.string()),
		source: v.optional(v.string()),
		message: v.optional(v.string()),
		response: v.optional(v.string()),
		eventType: v.optional(v.string()),
		tenantId: v.optional(v.string()),
		agentRole: v.optional(v.string()),
		agentAvatar: v.optional(v.string()),
	},
	handler: async (ctx, args) => {
		const tenantId = args.tenantId;

		// Find existing task by runId
		let taskQuery = ctx.db
			.query("tasks")
			.filter((q) => q.eq(q.field("openclawRunId"), args.runId));
		if (tenantId) {
			taskQuery = taskQuery.filter((q) => q.eq(q.field("tenantId"), tenantId));
		}
		const task = await taskQuery.first();
		if (task && tenantId && !task.tenantId) {
			await ctx.db.patch(task._id, { tenantId });
		}

		// Find or create system agent
		let systemAgentQuery = ctx.db
			.query("agents")
			.filter((q) => q.eq(q.field("name"), SYSTEM_AGENT_NAME));
		if (tenantId) {
			systemAgentQuery = systemAgentQuery.filter((q) =>
				q.eq(q.field("tenantId"), tenantId),
			);
		}
		let systemAgent = await systemAgentQuery.first();

		if (!systemAgent) {
			const agentId = await ctx.db.insert("agents", {
				name: SYSTEM_AGENT_NAME,
				role: "AI Assistant",
				status: "active",
				level: "SPC",
				avatar: "🤖",
				tenantId,
			});
			systemAgent = await ctx.db.get(agentId);
		}

		let namedAgent: typeof systemAgent | null = null;
		if (args.agentId) {
			let namedAgentQuery = ctx.db
				.query("agents")
				.filter((q) => q.eq(q.field("name"), args.agentId));
			if (tenantId) {
				namedAgentQuery = namedAgentQuery.filter((q) =>
					q.eq(q.field("tenantId"), tenantId),
				);
			}
			namedAgent = await namedAgentQuery.first();

			// Auto-register if missing
			if (!namedAgent) {
				const newAgentId = await ctx.db.insert("agents", {
					name: args.agentId,
					role: args.agentRole || "Agent",
					status: "active",
					level: "SPC",
					avatar: args.agentAvatar || "🤖",
					tenantId,
				});
				namedAgent = await ctx.db.get(newAgentId);
			}
		}

		const agent = namedAgent || systemAgent;
		const now = Date.now();

		if (args.action === "start") {
			if (!task) {
				const title = args.prompt
					? summarizePrompt(args.prompt)
					: `Agent task ${args.runId.slice(0, 8)}`;

				const description = args.prompt || `OpenClaw agent task\nRun ID: ${args.runId}`;

				const taskId = await ctx.db.insert("tasks", {
					title,
					description,
					status: "in_progress",
					assigneeIds: agent ? [agent._id] : [],
					tags: ["openclaw"],
					sessionKey: args.sessionKey,
					openclawRunId: args.runId,
					startedAt: now,
					tenantId,
				});

				if (agent) {
					const sourcePrefix = args.source ? `**${args.source}:** ` : "";
					await ctx.db.insert("messages", {
						taskId,
						fromAgentId: agent._id,
						content: `🚀 **Started**\n\n${sourcePrefix}${args.prompt || "N/A"}`,
						attachments: [],
						tenantId,
					});

					await ctx.db.insert("activities", {
						type: "status_update",
						agentId: agent._id,
						message: `started "${title}"`,
						targetId: taskId,
						tenantId,
					});
				}
			} else if (args.prompt && task.title.startsWith("Agent task")) {
				const title = summarizePrompt(args.prompt);
				await ctx.db.patch(task._id, {
					title,
					description: args.prompt,
					startedAt: now,
				});
			} else {
				// Update start time for existing task
				await ctx.db.patch(task._id, { startedAt: now });
			}
		} else if (args.action === "progress" && task && agent) {
			await ctx.db.insert("messages", {
				taskId: task._id,
				fromAgentId: agent._id,
				content: args.message || "Progress update",
				attachments: [],
				tenantId,
			});
		} else if (args.action === "end" && task) {
			await ctx.db.patch(task._id, { status: "done" });

			// Calculate duration
			const startTime = task.startedAt || task._creationTime;
			const duration = now - startTime;
			const durationStr = formatDuration(duration);

			if (agent) {
				// Include the response and duration in the completion message
				let completionMsg = `✅ **Completed** in **${durationStr}**`;
				if (args.response) {
					completionMsg += `\n\n${args.response}`;
				}

				await ctx.db.insert("messages", {
					taskId: task._id,
					fromAgentId: agent._id,
					content: completionMsg,
					attachments: [],
					tenantId,
				});

				await ctx.db.insert("activities", {
					type: "status_update",
					agentId: agent._id,
					message: `completed "${task.title}" in ${durationStr}`,
					targetId: task._id,
					tenantId,
				});
			}
		} else if (args.action === "error" && task) {
			await ctx.db.patch(task._id, { status: "review" });

			// Calculate duration even for errors
			const startTime = task.startedAt || task._creationTime;
			const duration = now - startTime;
			const durationStr = formatDuration(duration);

			if (agent) {
				await ctx.db.insert("messages", {
					taskId: task._id,
					fromAgentId: agent._id,
					content: `❌ **Error** after **${durationStr}**\n\n${args.error || "Unknown error"}`,
					attachments: [],
					tenantId,
				});

				await ctx.db.insert("activities", {
					type: "status_update",
					agentId: agent._id,
					message: `error on "${task.title}" after ${durationStr}`,
					targetId: task._id,
					tenantId,
				});
			}
		}
	},
});

export const sendTestEvent = mutation({
	args: {},
	handler: async (ctx) => {
		const tenantId = await requireTenantId(ctx);
		const now = Date.now();
		const runId = `test-${now}`;
		const title = "OpenClaw Test Event";
		const systemAgent = await ensureSystemAgent(ctx, tenantId);

		const taskId = await ctx.db.insert("tasks", {
			title,
			description: "Test event created from Mission Control settings.",
			status: "inbox",
			assigneeIds: [],
			tags: ["openclaw", "test"],
			openclawRunId: runId,
			startedAt: now,
			tenantId,
		});

		await ctx.db.insert("messages", {
			taskId,
			fromAgentId: systemAgent._id,
			content: "✅ Test event received successfully.",
			attachments: [],
			tenantId,
		});

		await ctx.db.insert("activities", {
			type: "status_update",
			agentId: systemAgent._id,
			message: `sent test event "${title}"`,
			targetId: taskId,
			tenantId,
		});

		return { ok: true };
	},
});

async function ensureSystemAgent(ctx: any, tenantId: string) {
	let agentQuery = ctx.db
		.query("agents")
		.filter((q: any) => q.eq(q.field("name"), SYSTEM_AGENT_NAME))
		.filter((q: any) => q.eq(q.field("tenantId"), tenantId));
	let agent = await agentQuery.first();
	if (!agent) {
		const agentId = await ctx.db.insert("agents", {
			name: SYSTEM_AGENT_NAME,
			role: "AI Assistant",
			status: "active",
			level: "SPC",
			avatar: "🤖",
			tenantId,
		});
		agent = await ctx.db.get(agentId);
	}
	return agent;
}

function summarizePrompt(prompt: string): string {
	const cleaned = prompt.trim();
	const firstLine = cleaned.split("\n")[0].trim();
	if (firstLine.length <= 80) return firstLine;
	const truncated = firstLine.slice(0, 77);
	const lastSpace = truncated.lastIndexOf(" ");
	if (lastSpace > 50) return truncated.slice(0, lastSpace) + "...";
	return truncated + "...";
}
