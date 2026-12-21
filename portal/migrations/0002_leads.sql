-- Outreach: businesses you might work for, and everything that's happened with each one.

CREATE TABLE leads (
  id           INTEGER PRIMARY KEY,
  business     TEXT    NOT NULL,
  contact      TEXT,
  email        TEXT,
  phone        TEXT,
  website      TEXT,
  town         TEXT,
  -- How you reach them: email, phone, whatsapp, visit, letter.
  channel      TEXT    NOT NULL DEFAULT 'email',
  status       TEXT    NOT NULL DEFAULT 'to_contact'
               CHECK (status IN ('to_contact', 'contacted', 'replied', 'interested', 'won', 'declined', 'do_not_contact')),
  -- The next thing to do, and when. Null when there's nothing planned.
  next_date    INTEGER,
  next_action  TEXT,
  notes        TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX leads_next ON leads(status, next_date);

-- What happened, in order: you got in touch, they replied, a call, a note, a status change.
CREATE TABLE lead_events (
  id       INTEGER PRIMARY KEY,
  lead_id  INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  kind     TEXT    NOT NULL CHECK (kind IN ('sent', 'reply', 'call', 'note', 'status')),
  body     TEXT,
  at       INTEGER NOT NULL
);
CREATE INDEX lead_events_lead ON lead_events(lead_id, at);
