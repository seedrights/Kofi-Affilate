CREATE TABLE `affiliate_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`affiliate_id` integer NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`affiliate_id`) REFERENCES `affiliates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `affiliates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`referral_code` text NOT NULL,
	`access_hash` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `affiliates_referral_code_unique` ON `affiliates` (`referral_code`);--> statement-breakpoint
CREATE TABLE `click_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`affiliate_id` integer NOT NULL,
	`clicked_at` text NOT NULL,
	FOREIGN KEY (`affiliate_id`) REFERENCES `affiliates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `affiliate_login_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`referral_code` text NOT NULL,
	`bucket` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `affiliate_login_attempts_code_bucket` ON `affiliate_login_attempts` (`referral_code`,`bucket`);--> statement-breakpoint
CREATE TABLE `payments` (
	`message_id` text PRIMARY KEY NOT NULL,
	`affiliate_id` integer,
	`referral_code` text,
	`supporter_name` text DEFAULT 'Private supporter' NOT NULL,
	`amount` real NOT NULL,
	`currency` text NOT NULL,
	`event_time` text NOT NULL,
	`status` text NOT NULL,
	`transaction_type` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`affiliate_id`) REFERENCES `affiliates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `portal_audit` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_email` text NOT NULL,
	`action` text NOT NULL,
	`subject_id` text,
	`details` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `portal_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
