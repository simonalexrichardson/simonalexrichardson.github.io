-- Client portal. Times are unix milliseconds.

-- A business you look after.
CREATE TABLE clients (
  id            INTEGER PRIMARY KEY,
  business      TEXT    NOT NULL,
  website       TEXT,
  care_minutes  INTEGER NOT NULL DEFAULT 30,
  created_at    INTEGER NOT NULL
);

-- Someone who can sign in. Admins (you) have no client.
CREATE TABLE users (
  id          INTEGER PRIMARY KEY,
  client_id   INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL,
  email       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  is_admin    INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  last_seen   INTEGER
);

-- A change someone has asked for.
CREATE TABLE requests (
  id          INTEGER PRIMARY KEY,
  client_id   INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  created_by  INTEGER NOT NULL REFERENCES users(id),
  title       TEXT    NOT NULL,
  page        TEXT,
  urgency     TEXT    NOT NULL DEFAULT 'normal' CHECK (urgency IN ('low', 'normal', 'urgent')),
  status      TEXT    NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'done')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX requests_client ON requests(client_id, updated_at);
CREATE INDEX requests_status ON requests(status, updated_at);

-- The conversation on a request. The first message is the request itself.
CREATE TABLE messages (
  id          INTEGER PRIMARY KEY,
  request_id  INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  author_id   INTEGER REFERENCES users(id),
  body        TEXT    NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX messages_request ON messages(request_id, created_at);

-- Files attached to a message, stored in R2.
CREATE TABLE attachments (
  id            INTEGER PRIMARY KEY,
  message_id    INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  r2_key        TEXT    NOT NULL UNIQUE,
  filename      TEXT    NOT NULL,
  content_type  TEXT    NOT NULL,
  size          INTEGER NOT NULL,
  created_at    INTEGER NOT NULL
);

-- Care time used, counted against the monthly allowance.
CREATE TABLE time_entries (
  id          INTEGER PRIMARY KEY,
  request_id  INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  minutes     INTEGER NOT NULL CHECK (minutes > 0),
  note        TEXT,
  logged_at   INTEGER NOT NULL
);
CREATE INDEX time_request ON time_entries(request_id);

-- Sign-in links. Only a hash of the token is stored.
CREATE TABLE login_tokens (
  token_hash  TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER,
  created_at  INTEGER NOT NULL
);
CREATE INDEX login_tokens_user ON login_tokens(user_id, created_at);

-- Signed-in browsers. Only a hash of the cookie is stored.
CREATE TABLE sessions (
  id_hash     TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

-- Every email goes through here first, so nothing is lost if a send fails.
CREATE TABLE outbox (
  id          INTEGER PRIMARY KEY,
  to_email    TEXT    NOT NULL,
  subject     TEXT    NOT NULL,
  text        TEXT    NOT NULL,
  html        TEXT    NOT NULL,
  created_at  INTEGER NOT NULL,
  sent_at     INTEGER,
  attempts    INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT
);
CREATE INDEX outbox_pending ON outbox(sent_at, attempts);
