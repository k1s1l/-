import { PrismaClient } from "@prisma/client";

export function createDb() {
  return new PrismaClient();
}
export type Db = ReturnType<typeof createDb>;
