import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const affiliates = sqliteTable("affiliates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  referralCode: text("referral_code").notNull().unique(),
  accessHash: text("access_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

export const payments = sqliteTable("payments", {
  messageId: text("message_id").primaryKey(),
  affiliateId: integer("affiliate_id").references(() => affiliates.id),
  referralCode: text("referral_code"),
  supporterName: text("supporter_name").notNull().default("Private supporter"),
  amount: real("amount").notNull(),
  currency: text("currency").notNull(),
  eventTime: text("event_time").notNull(),
  status: text("status", { enum: ["confirmed", "unverified", "excluded"] }).notNull(),
  transactionType: text("transaction_type").notNull(),
  createdAt: text("created_at").notNull(),
});

export const clickEvents = sqliteTable("click_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  affiliateId: integer("affiliate_id").notNull().references(() => affiliates.id),
  clickedAt: text("clicked_at").notNull(),
});

export const affiliateSessions = sqliteTable("affiliate_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  affiliateId: integer("affiliate_id").notNull().references(() => affiliates.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
});

export const loginAttempts = sqliteTable("affiliate_login_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  referralCode: text("referral_code").notNull(),
  bucket: integer("bucket").notNull(),
  attempts: integer("attempts").notNull().default(0),
}, (table) => ({
  codeBucket: uniqueIndex("affiliate_login_attempts_code_bucket").on(table.referralCode, table.bucket),
}));

export const portalSettings = sqliteTable("portal_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const portalAudit = sqliteTable("portal_audit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actorEmail: text("actor_email").notNull(),
  action: text("action").notNull(),
  subjectId: text("subject_id"),
  details: text("details"),
  createdAt: text("created_at").notNull(),
});
