import app from "./app";
import { appConfig } from "./config/app-config";
import prisma from "./config/prisma";
import env from "./config/env";
import { ensureUploadFolders } from "./config/storage";
import { startBookingPaymentScheduler } from "./modules/b2b-booking/b2b-booking.scheduler";
import { startEmailOutboxScheduler } from "./modules/email-template/email-outbox.scheduler";
import { startWhatsAppOutboxScheduler } from "./modules/whatsapp/whatsapp-outbox.scheduler";
import { b2bBookingService, emailOutboxService, whatsappOutboxService } from "./config/container";
import { syncBuiltInPartnerRoles } from "./modules/b2b-common/b2b-permissions";
// ── Crash guards ───────────────────────────────────────────────────────────
process.on("uncaughtException", (err: Error) => {
  console.error("❌ UNCAUGHT EXCEPTION — shutting down:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason: unknown) => {
  console.error("❌ UNHANDLED REJECTION — shutting down:", reason);
  process.exit(1);
});

// ── Graceful shutdown ──────────────────────────────────────────────────────
const shutdown = async (
  signal: string,
  server: ReturnType<typeof app.listen>,
) => {
  console.log(`\n${signal} received — shutting down gracefully`);

  // Stop accepting new connections
  server.close(async () => {
    console.log("✅ HTTP server closed");

    try {
      await prisma.$disconnect();
      console.log("✅ Database disconnected");
    } catch (err) {
      console.error("❌ Error disconnecting database:", err);
    }

    process.exit(0);
  });

  // Force-kill if drain takes too long
  setTimeout(() => {
    console.error("❌ Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
};

// ── Bootstrap ──────────────────────────────────────────────────────────────
async function startServer() {
  try {
    await ensureUploadFolders();
    
    console.log("✅ Upload folders ready");
    await prisma.$queryRaw`SELECT 1`;
    console.log("✅ Database query test passed");
    await syncBuiltInPartnerRoles(prisma)
      .then(() => console.log("✅ Built-in agency roles synced"))
      .catch((err) => console.error("❌ Could not sync built-in agency roles:", err));

    const onListen = () => {
      console.log(`🚀 Server running on ${appConfig.port}`);
      console.log(`🌍 Environment: ${appConfig.env}`);
    };
    // Passenger (cPanel Node) may give a unix socket path instead of a port number.
    const server =
      typeof appConfig.port === "string"
        ? app.listen(appConfig.port, onListen)
        : app.listen(appConfig.port, appConfig.host, onListen);

    startBookingPaymentScheduler(b2bBookingService, (err) => console.error("❌ Booking payment sweep failed:", err));
    startEmailOutboxScheduler(emailOutboxService, (err) => console.error("❌ Email queue run failed:", err));
    startWhatsAppOutboxScheduler(whatsappOutboxService, (err) => console.error("❌ WhatsApp queue run failed:", err));

    process.on("SIGTERM", () => shutdown("SIGTERM", server));
    process.on("SIGINT", () => shutdown("SIGINT", server));
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

startServer();
