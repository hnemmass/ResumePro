import { createAuthClient } from "better-auth/client";
import { magicLinkClient } from "better-auth/client/plugins";

/**
 * Sign-in starts in the browser on purpose: the library applies its rate limit
 * to HTTP requests only, not to calls made from server code.
 */
export const authClient = createAuthClient({ plugins: [magicLinkClient()] });
