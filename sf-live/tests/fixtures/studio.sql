CREATE TABLE `studios` (
	`owner` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`snapshot` text NOT NULL,
	`modified` integer NOT NULL
);
