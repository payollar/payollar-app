import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

// Create a singleton Prisma client instance with improved connection handling
function createPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    errorFormat: "pretty",
  });
}

// Use singleton pattern to ensure only one Prisma client instance.
// Recreate after `prisma generate` if the cached client is missing new models.
// Models that must exist on a cached client. If any is missing (for example after
// `prisma generate` added new models while `pnpm dev` was running), recreate the client.
const REQUIRED_DELEGATES = [
  "dispute",
  "event",
  "eventSponsorshipPackage",
  "eventProposal",
  "eventPartnership",
  "eventProposalMessage",
  "eventDeliverable",
  "eventReport",
  "brandReview",
  "referral",
  "socialConnection",
  "flexPolicy",
  "flexPaymentPlan",
  "flexReminder",
  "flexClientRestriction",
];

function hasRequiredDelegates(client) {
  return REQUIRED_DELEGATES.every((name) => Boolean(client?.[name]));
}

/** Bust cached client after schema fields are added (e.g. MediaAgency.mediaTypes). */
const PRISMA_CLIENT_GENERATION = "media-agency-media-types-v1";

function hasCurrentSchema(client) {
  if (!client) return false;
  // Prisma DMMF lists model fields; if mediaTypes is missing, regenerate cache.
  try {
    const models = client._runtimeDataModel?.models || client._dmmf?.datamodel?.models;
    if (!models) return true; // can't inspect — assume ok
    const agency =
      models.MediaAgency ||
      (Array.isArray(models)
        ? models.find((m) => m.name === "MediaAgency")
        : null);
    if (!agency) return true;
    const fields = agency.fields || [];
    const names = Array.isArray(fields)
      ? fields.map((f) => f.name || f)
      : Object.keys(fields);
    return names.includes("username") && names.includes("mediaTypes");
  } catch {
    return true;
  }
}

function getPrismaClient() {
  const existing = globalForPrisma.prisma;
  const generationOk =
    globalForPrisma.__prismaGeneration === PRISMA_CLIENT_GENERATION;

  if (
    hasRequiredDelegates(existing) &&
    generationOk &&
    hasCurrentSchema(existing)
  ) {
    return existing;
  }

  if (existing) {
    existing.$disconnect().catch(() => {});
  }

  const client = createPrismaClient();
  globalForPrisma.prisma = client;
  globalForPrisma.__prismaGeneration = PRISMA_CLIENT_GENERATION;
  return client;
}

export const db = getPrismaClient();

// Handle connection errors and reconnect
// Only run in Node.js runtime (not Edge Runtime)
if (typeof process !== "undefined" && typeof process.on === "function") {
  // Handle graceful shutdown
  const gracefulShutdown = async () => {
    try {
      await db.$disconnect();
    } catch (error) {
      console.error("Error during database disconnect:", error);
    }
  };

  process.on("beforeExit", gracefulShutdown);
  process.on("SIGINT", gracefulShutdown);
  process.on("SIGTERM", gracefulShutdown);

  // Handle uncaught exceptions and reconnect
  process.on("unhandledRejection", async (reason) => {
    if (reason && typeof reason === "object" && "kind" in reason) {
      const prismaError = reason;
      if (prismaError.kind === "Closed") {
        console.warn("Prisma connection closed, attempting to reconnect...");
        try {
          await db.$connect();
        } catch (error) {
          console.error("Failed to reconnect to database:", error);
        }
      }
    }
  });
}

// Add connection health check helper with retry logic
export async function checkDatabaseConnection(retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      await db.$queryRaw`SELECT 1`;
      return { connected: true };
    } catch (error) {
      if (error && typeof error === "object" && "kind" in error && error.kind === "Closed" && i < retries - 1) {
        console.warn(`Database connection closed, retrying... (${i + 1}/${retries})`);
        try {
          await db.$connect();
          await new Promise((resolve) => setTimeout(resolve, 1000 * (i + 1)));
        } catch (connectError) {
          console.error("Failed to reconnect:", connectError);
        }
      } else if (i === retries - 1) {
        console.error("Database connection check failed after retries:", error);
        return { connected: false, error };
      }
    }
  }
  return { connected: false, error: "Max retries reached" };
}

// Helper function to execute queries with automatic reconnection
export async function executeWithRetry(queryFn, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await queryFn();
    } catch (error) {
      if (error && typeof error === "object" && "kind" in error && error.kind === "Closed" && i < retries - 1) {
        console.warn(`Connection closed, reconnecting... (${i + 1}/${retries})`);
        try {
          await db.$connect();
          await new Promise((resolve) => setTimeout(resolve, 500));
        } catch (connectError) {
          console.error("Failed to reconnect:", connectError);
        }
      } else {
        throw error;
      }
    }
  }
  throw new Error("Max retries reached");
}

// globalThis.prisma: This global variable ensures that the Prisma client instance is
// reused across hot reloads during development. Without this, each time your application
// reloads, a new instance of the Prisma client would be created, potentially leading
// to connection issues.
