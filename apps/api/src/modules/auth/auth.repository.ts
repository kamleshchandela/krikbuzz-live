import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Role } from '@krikbuzz/contracts';
import { DB_TOKEN, type Database } from '../../database/client.js';
import { users } from '../../database/schema/index.js';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

@Injectable()
export class AuthRepository {
  constructor(@Inject(DB_TOKEN) private readonly db: Database) {}

  async findByEmail(email: string): Promise<UserRow | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return rows[0] ?? null;
  }

  async findById(id: string): Promise<UserRow | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async createFan(input: {
    email: string;
    name: string;
    passwordHash: string;
  }): Promise<UserRow> {
    const rows = await this.db
      .insert(users)
      .values({
        email: input.email,
        name: input.name,
        passwordHash: input.passwordHash,
        role: 'fan',
      })
      .returning();
    return rows[0]!;
  }
}
