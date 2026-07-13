import { PrismaClient } from "@prisma/client";

// Standard Next.js dev-mode singleton: hot reload re-evaluates modules, and
// without this each reload would leak a new client/connection pool.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
