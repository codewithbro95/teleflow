CREATE TABLE `remote_commands` (
	`sequence` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session` text NOT NULL,
	`id` text NOT NULL,
	`action` text NOT NULL,
	`value` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remote_commands_id_unique` ON `remote_commands` (`id`);--> statement-breakpoint
CREATE INDEX `commands_session_sequence` ON `remote_commands` (`session`,`sequence`);--> statement-breakpoint
CREATE TABLE `remote_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`host_hash` text NOT NULL,
	`remote_hash` text NOT NULL,
	`state` text NOT NULL,
	`expires` integer NOT NULL,
	`heartbeat` integer NOT NULL,
	`remote_seen` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sessions_expiry` ON `remote_sessions` (`expires`);