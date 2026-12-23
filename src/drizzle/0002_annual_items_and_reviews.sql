DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '生活',
  status TEXT NOT NULL DEFAULT 'todo',
  month INTEGER,
  note TEXT NOT NULL DEFAULT '',
  rating INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL UNIQUE,
  keyword TEXT NOT NULL DEFAULT '',
  score INTEGER,
  highlights TEXT NOT NULL DEFAULT '',
  lessons TEXT NOT NULL DEFAULT '',
  gratitude TEXT NOT NULL DEFAULT '',
  next_plan TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
