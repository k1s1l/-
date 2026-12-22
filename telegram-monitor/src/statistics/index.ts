import type { Db } from "../database";
import { where, type Filter } from "../archive/messageArchive";

export async function collectStats(db: Db, f: Filter) {
  const w = where(f);
  const deletedWhere = { ...w, deletedAt: { not: null } };
  const [total, deleted, byType, deletedByType, top, batches, groups] = await Promise.all([
    db.message.count({ where: w }),
    db.message.count({ where: deletedWhere }),
    db.message.groupBy({ by: ["type"], where: w, _count: { _all: true } }),
    db.message.groupBy({ by: ["type"], where: deletedWhere, _count: { _all: true } }),
    db.message.groupBy({ by: ["senderId"], where: w, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 5 }),
    db.message.groupBy({ by: ["batchId"], where: { ...deletedWhere, batchId: { not: null } }, _count: { _all: true } }),
    db.chat.count({ where: { archiving: true } }),
  ]);
  const topUsers = await Promise.all(
    top.map(async (t) => ({
      name: (await db.message.findFirst({ where: { senderId: t.senderId }, orderBy: { id: "desc" } }))!.senderName,
      count: t._count.id,
    })),
  );
  const toMap = (rows: typeof byType) => Object.fromEntries(rows.map((r) => [r.type, r._count._all]));
  return { total, deleted, byType: toMap(byType), deletedByType: toMap(deletedByType), topUsers, batches: batches.length, groups };
}
