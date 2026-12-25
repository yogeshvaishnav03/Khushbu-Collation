import { handle } from "../../../../api/src/hosted";

/** Used when hosted. On your own computer, next.config.ts sends /api to the separate API program instead. */
export const config = { api: { bodyParser: false, externalResolver: true } };
export default handle;
