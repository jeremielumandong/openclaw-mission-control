# Mission Control Setup Guide 🚀

Integrate your OpenClaw agent with **Mission Control**—a shared Convex backend for task tracking, agent collaboration, and state persistence.

## 1. Deploy Mission Control (Backend)

First, you need a running Convex instance to serve as the brain.

1.  **Clone the Mission Control repo** (or use the provided `mission-control` folder).
2.  **Install dependencies:**
    ```bash
    cd mission-control
    npm install
    ```
3.  **Deploy to production:**
    ```bash
    npx convex deploy
    ```
4.  **Get your Deployment URL:**
    *   Go to your Convex Dashboard settings.
    *   Find the **HTTP Actions URL** (e.g., `https://impressive-ermine-252.convex.site`).
    *   *Note: Do not use the Vercel/Frontend URL for the webhook.*

## 2. Generate an API Token

Secure your webhook so only your OpenClaw agent can post updates.

1.  Open your Convex Dashboard (Data view).
2.  Go to the `apiTokens` table (or use the CLI/REPL to generate one).
3.  Create a token (e.g., `mc_live_...`).
4.  **Save this token.** You will need it for OpenClaw.

## 3. Configure OpenClaw

Tell your OpenClaw agent where Mission Control lives. You can store this in your `TOOLS.md` or a dedicated `SKILL.md` if you wrap this in a tool.

**Recommended:** Add this to your `TOOLS.md` or `AGENTS.md` context files so the AI always knows where to report.

```markdown
# Mission Control Configuration

- **Webhook URL:** `https://<your-deployment>.convex.site/openclaw/event`
- **Auth Token:** `Bearer <your-token>`
```

*Security Note:* For production, avoid pasting tokens in plain text if possible. Use environment variables or OpenClaw's secret management if available.

## 4. AI Prompt Examples

Once configured, you can interact with Mission Control using natural language. The AI will use `curl` or custom tools to sync.

### ➤ Sync & Status
> "Sync with the board and check for new tasks."
> "Wake up the QA team and report status."

### ➤ Task Management
> "Create a task for 'Research Competitors' and assign it to Vision."
> "Mark the 'Database Migration' task as Done."
> "Add a comment to the 'UI Polish' task: 'Fixed the mobile layout bug'."

### ➤ Reporting
> "Generate a summary of all active tasks for the weekly report."
> "Who is working on the 'Video Script' right now?"

## 5. Technical Integration (Under the Hood)

If you are building a custom skill or script, here is the curl command the agent uses:

```bash
curl -X POST <WEBHOOK_URL> \
  -H "Content-Type: application/json" \
  -H "Authorization: <AUTH_TOKEN>" \
  -d '{
    "runId": "unique-run-id",
    "action": "start",  # start | progress | end | error
    "prompt": "User request text",
    "agentId": "AgentName"
  }'
```

### Event Lifecycle
1.  **Start:** Creates a task on the board (In Progress).
2.  **Progress:** Adds comments/logs to the task.
3.  **End:** Marks the task as Done.
4.  **Error:** Marks the task as Review/Blocked.
