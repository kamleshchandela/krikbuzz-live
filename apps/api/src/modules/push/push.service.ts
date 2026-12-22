import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import webpush from 'web-push';
import type { BallEvent, PushSubscribeRequest } from '@krikbuzz/contracts';
import type { AppEnv } from '../../config/env.js';
import { ENV_TOKEN } from '../../common/auth.guard.js';
import { DB_TOKEN, type Database } from '../../database/client.js';
import { pushSubscriptions } from '../../database/schema/index.js';

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly enabled: boolean;
  private readonly publicKey: string | null;

  constructor(
    @Inject(DB_TOKEN) private readonly db: Database,
    @Inject(ENV_TOKEN) env: AppEnv,
  ) {
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      webpush.setVapidDetails(
        env.VAPID_SUBJECT || 'mailto:admin@krikbuzz.live',
        env.VAPID_PUBLIC_KEY,
        env.VAPID_PRIVATE_KEY,
      );
      this.enabled = true;
      this.publicKey = env.VAPID_PUBLIC_KEY;
    } else {
      this.enabled = false;
      this.publicKey = null;
    }
  }

  getPublicKey(): string | null {
    return this.publicKey;
  }

  async subscribe(userId: string, sub: PushSubscribeRequest): Promise<{ subscribed: boolean }> {
    await this.db
      .insert(pushSubscriptions)
      .values({
        userId,
        endpoint: sub.endpoint,
        keys: sub.keys,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId, keys: sub.keys },
      });
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string): Promise<{ unsubscribed: boolean }> {
    await this.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
    return { unsubscribed: true };
  }

  async notifyWicket(matchId: string, ball: BallEvent): Promise<void> {
    if (!this.enabled || !ball.wicket) return;

    try {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000);
      const subs = await this.db
        .select()
        .from(pushSubscriptions)
        .where(
          or(
            isNull(pushSubscriptions.lastSentAt),
            lt(pushSubscriptions.lastSentAt, fiveMinutesAgo),
          ),
        );

      if (subs.length === 0) return;

      const payload = JSON.stringify({
        title: `WICKET! ${ball.wicket.playerOutName} out`,
        body: `${ball.score.runs}/${ball.score.wickets} (${ball.score.overs} ov) — ${ball.commentary ?? ball.wicket.kind}`,
        url: `/match/${matchId}`,
      });

      await Promise.all(
        subs.map(async (sub) => {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: sub.keys },
              payload,
            );
            await this.db
              .update(pushSubscriptions)
              .set({ lastSentAt: new Date() })
              .where(eq(pushSubscriptions.id, sub.id));
          } catch (err: unknown) {
            const status = (err as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) {
              await this.db
                .delete(pushSubscriptions)
                .where(eq(pushSubscriptions.id, sub.id));
            }
          }
        }),
      );
    } catch (err) {
      this.logger.warn(
        `Web push dispatch failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    }
  }
}
