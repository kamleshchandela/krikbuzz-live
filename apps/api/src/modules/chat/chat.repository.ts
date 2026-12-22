import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, lt, lte } from 'drizzle-orm';
import type { ChatMessage } from '@krikbuzz/contracts';
import { DB_TOKEN, type Database } from '../../database/client.js';
import { chatMessages } from '../../database/schema/index.js';

function rowToChatMessage(row: typeof chatMessages.$inferSelect): ChatMessage {
  return {
    id: Number(row.id),
    matchId: row.matchId,
    userId: row.userId,
    userName: row.userName,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class ChatRepository {
  constructor(@Inject(DB_TOKEN) private readonly db: Database) {}

  async getMessages(matchId: string, beforeId?: number, limit = 50): Promise<ChatMessage[]> {
    const whereClause = beforeId
      ? and(eq(chatMessages.matchId, matchId), lt(chatMessages.id, beforeId))
      : eq(chatMessages.matchId, matchId);

    const rows = await this.db
      .select()
      .from(chatMessages)
      .where(whereClause)
      .orderBy(desc(chatMessages.id))
      .limit(limit);

    return rows.reverse().map(rowToChatMessage);
  }

  async insertMessage(input: {
    matchId: string;
    userId: string;
    userName: string;
    text: string;
  }): Promise<ChatMessage> {
    const rows = await this.db
      .insert(chatMessages)
      .values({
        matchId: input.matchId,
        userId: input.userId,
        userName: input.userName,
        text: input.text,
      })
      .returning();
    return rowToChatMessage(rows[0]!);
  }

  async pruneOldMessages(matchId: string, keepCount = 500): Promise<number> {
    const thresholdRows = await this.db
      .select({ id: chatMessages.id })
      .from(chatMessages)
      .where(eq(chatMessages.matchId, matchId))
      .orderBy(desc(chatMessages.id))
      .offset(keepCount)
      .limit(1);

    if (thresholdRows.length === 0) return 0;
    const cutoffId = Number(thresholdRows[0]!.id);
    const deleted = await this.db
      .delete(chatMessages)
      .where(and(eq(chatMessages.matchId, matchId), lte(chatMessages.id, cutoffId)))
      .returning({ id: chatMessages.id });
    return deleted.length;
  }
}
