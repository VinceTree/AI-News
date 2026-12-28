CREATE TABLE `articles` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`payload` text NOT NULL,
	`lookup` text NOT NULL,
	FOREIGN KEY (`day`) REFERENCES `issues`(`day`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `bookmarks` (
	`reader` text NOT NULL,
	`article` text NOT NULL,
	`saved` text NOT NULL,
	PRIMARY KEY(`reader`, `article`),
	FOREIGN KEY (`article`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `issues` (
	`day` text PRIMARY KEY NOT NULL,
	`updated` text NOT NULL,
	`coverage` text NOT NULL
);
