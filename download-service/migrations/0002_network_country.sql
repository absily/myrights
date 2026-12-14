ALTER TABLE download_requests ADD COLUMN network_country TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS download_requests_network_country ON download_requests(network_country);
