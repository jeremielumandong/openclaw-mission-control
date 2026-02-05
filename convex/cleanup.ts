import { internalMutation, internalQuery } from "./_generated/server";

export const listAll = internalQuery({
  args: {},
  handler: async (ctx) => {
    const agents = await ctx.db.query("agents").collect();
    const tasks = await ctx.db.query("tasks").collect();
    const messages = await ctx.db.query("messages").collect();
    const activities = await ctx.db.query("activities").collect();
    const documents = await ctx.db.query("documents").collect();
    const notifications = await ctx.db.query("notifications").collect();

    return {
      agents: agents.map((a) => ({ _id: a._id, name: a.name, role: a.role, avatar: a.avatar })),
      counts: {
        agents: agents.length,
        tasks: tasks.length,
        messages: messages.length,
        activities: activities.length,
        documents: documents.length,
        notifications: notifications.length,
      },
    };
  },
});

export const wipeExceptAgents = internalMutation({
  args: {},
  handler: async (ctx) => {
    const tables = ["tasks", "messages", "activities", "documents", "notifications"] as const;
    const counts: Record<string, number> = {};

    for (const table of tables) {
      const rows = await ctx.db.query(table).collect();
      counts[table] = rows.length;
      for (const row of rows) {
        await ctx.db.delete(row._id);
      }
    }

    // Reset agent status to idle and clear currentTaskId
    const agents = await ctx.db.query("agents").collect();
    for (const agent of agents) {
      await ctx.db.patch(agent._id, { status: "idle", currentTaskId: undefined, sessionKey: undefined });
    }

    return { deleted: counts, agentsReset: agents.length };
  },
});
