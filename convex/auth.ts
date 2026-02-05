import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";

/**
 * Restricted Password provider — blocks open registration.
 *
 * Only emails listed in the ALLOWED_EMAILS environment variable (comma-separated)
 * can create accounts. If ALLOWED_EMAILS is empty or unset, ALL registration is blocked.
 *
 * Set in Convex dashboard: Settings > Environment Variables
 *   ALLOWED_EMAILS=admin@example.com,other@example.com
 */
const RestrictedPassword = Password({
	profile(params) {
		const allowedRaw = process.env.ALLOWED_EMAILS || "";
		const allowed = allowedRaw
			.split(",")
			.map((e) => e.trim().toLowerCase())
			.filter(Boolean);

		const email = String(params.email).toLowerCase();

		// If no allowlist configured, block all registration
		if (allowed.length === 0 || !allowed.includes(email)) {
			throw new Error("Registration is disabled. Contact the administrator.");
		}

		return { email };
	},
});

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
	providers: [RestrictedPassword],
});
