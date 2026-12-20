// Vitest doesn't load .env into process.env (Next.js does that for the app),
// so integration tests load it here before any test module calls getEnv().
import { config } from "dotenv";

config({ quiet: true });
