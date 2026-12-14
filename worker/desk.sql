-- The iPad desk display's D1 database (bound as DESK; worker/index.js).
-- desk_items: the dates. source is
-- 'owner' (rows you insert yourself) or 'remote' (added on the remote page).
CREATE TABLE IF NOT EXISTS desk_items (id INTEGER PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'event', md TEXT, date TEXT, end_date TEXT, source TEXT NOT NULL DEFAULT 'owner');
-- desk_keys: SHA-256 of each key. role 'read' (the iPad) or 'control' (the remote page).
CREATE TABLE IF NOT EXISTS desk_keys (hash TEXT PRIMARY KEY, label TEXT, role TEXT NOT NULL DEFAULT 'read');
-- desk_state: one row, what the remote page last set (JSON), and a counter the iPad watches.
CREATE TABLE IF NOT EXISTS desk_state (id INTEGER PRIMARY KEY CHECK (id = 1), settings TEXT NOT NULL, rev INTEGER NOT NULL, updated TEXT);
-- desk_photos: the photo mode's photos, JPEGs resized by the remote page.
-- At most 100 of at most 1 MB (worker/index.js), inside the free plan.
CREATE TABLE IF NOT EXISTS desk_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, data BLOB NOT NULL, w INTEGER, h INTEGER, bytes INTEGER, added TEXT, fx REAL, fy REAL, fz REAL);
-- fx, fy: where a photo's crop leans, 0-100 across and down (NULL: the
-- default, 50 30 in the frame). Added later to a table that already had rows:
-- fz: its zoom, 1 to 4 (NULL: 1).
-- ALTER TABLE desk_photos ADD COLUMN fx REAL; ALTER TABLE desk_photos ADD COLUMN fy REAL; ALTER TABLE desk_photos ADD COLUMN fz REAL;

-- desk_wifi: the home Wi-Fi for the desk's guest QR code, set from the remote
-- page with the control key and read by the iPad with its read key. Only here,
-- never in the repo.
CREATE TABLE IF NOT EXISTS desk_wifi (id INTEGER PRIMARY KEY CHECK (id = 1), ssid TEXT NOT NULL, pass TEXT NOT NULL, sec TEXT NOT NULL, updated TEXT);

-- desk_jam: the invite link of a Spotify Jam, pasted on the remote page, for a
-- QR code on the iPad's wifi screen. at is when it was set (ms); it lapses
-- after 6 hours.
CREATE TABLE IF NOT EXISTS desk_jam (id INTEGER PRIMARY KEY CHECK (id = 1), link TEXT NOT NULL, at INTEGER NOT NULL);

-- desk_place: where the desk is, for the weather, set on the remote page (the
-- vars in wrangler.jsonc are used until it is). One row; 2-decimal coordinates.
CREATE TABLE IF NOT EXISTS desk_place (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, tz TEXT, updated TEXT);

-- desk_seen: the last time each browser (by user agent) asked for settings,
-- so you can tell whether the iPad is still reaching the server.
CREATE TABLE IF NOT EXISTS desk_seen (ua TEXT PRIMARY KEY, role TEXT, at TEXT);
