import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
export const sessions = sqliteTable(
  "remote_sessions",
  {
    id: text("id").primaryKey(),
    creator: text("creator"),
    hostHash: text("host_hash").notNull(),
    remoteHash: text("remote_hash").notNull(),
    state: text("state").notNull(),
    expires: integer("expires").notNull(),
    heartbeat: integer("heartbeat").notNull(),
    remoteSeen: integer("remote_seen").notNull().default(0),
  },
  (t) => [index("sessions_expiry").on(t.expires)],
);
export const commands = sqliteTable(
  "remote_commands",
  {
    sequence: integer("sequence").primaryKey({ autoIncrement: true }),
    session: text("session").notNull(),
    id: text("id").notNull().unique(),
    action: text("action").notNull(),
    value: text("value"),
    created: integer("created").notNull(),
  },
  (t) => [index("commands_session_sequence").on(t.session, t.sequence)],
);
