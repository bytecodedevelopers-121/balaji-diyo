import { CorsOptions } from "cors";
import env from "./env";
import { appConfig } from "./app-config";

const allowedOrigins = env.ALLOWED_ORIGINS
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (appConfig.isDevelopment || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    callback(new Error(`CORS: origin '${origin}' is not allowed`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
  // The admin app runs on another origin and shows a notice when an export was cut short.
  exposedHeaders: ["X-Export-Truncated"],
  optionsSuccessStatus: 200,
};