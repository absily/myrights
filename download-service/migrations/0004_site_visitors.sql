CREATE TABLE IF NOT EXISTS site_daily_visitors (
  day TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (day, visitor_id)
) WITHOUT ROWID;
