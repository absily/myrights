CREATE TABLE IF NOT EXISTS download_requests (request_id TEXT PRIMARY KEY, day TEXT NOT NULL, country TEXT NOT NULL, code TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', purpose TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS download_requests_day ON download_requests(day);
CREATE INDEX IF NOT EXISTS download_requests_country ON download_requests(country);
