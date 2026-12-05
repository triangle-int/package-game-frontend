import { createAuthClient } from 'better-auth/svelte';
import { emailOTPClient } from 'better-auth/client/plugins';

// Same origin as the Bun server, so Better Auth's cookie session just works.
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
