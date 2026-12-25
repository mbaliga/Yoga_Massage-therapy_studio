-- Booking requests. Only what is needed to answer one.
CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  idem TEXT NOT NULL UNIQUE,          -- made by the visitor's page, so a double press stores one request
  created INTEGER NOT NULL,
  offer TEXT NOT NULL,
  offer_name TEXT NOT NULL,           -- the name as the visitor saw it, in case the offer changes later
  format TEXT NOT NULL CHECK (format IN ('in-person', 'online')),
  start INTEGER,                      -- null when the visitor wrote what suits them instead
  "end" INTEGER,
  preferred TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  note TEXT,
  zone TEXT,                          -- the visitor's time zone, so Kris can answer in their time
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled')),
  delete_after INTEGER NOT NULL,
  CHECK ((start IS NULL) = ("end" IS NULL)),
  CHECK (start IS NOT NULL OR preferred IS NOT NULL)
);
CREATE INDEX requests_time ON requests (start, "end");
CREATE INDEX requests_delete ON requests (delete_after);

-- Times Kris has taken out of the calendar.
CREATE TABLE blocks (id TEXT PRIMARY KEY, start INTEGER NOT NULL, "end" INTEGER NOT NULL, note TEXT, CHECK ("end" > start));
CREATE INDEX blocks_time ON blocks (start, "end");

CREATE TABLE letter (email TEXT PRIMARY KEY, created INTEGER NOT NULL);

-- Counts requests per visitor for an hour. The key is a hash with a random salt that is thrown away
-- within two days, so an address can't be worked out from it.
CREATE TABLE rate (key TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE salt (day TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  published INTEGER
);
CREATE INDEX posts_published ON posts (status, published);
