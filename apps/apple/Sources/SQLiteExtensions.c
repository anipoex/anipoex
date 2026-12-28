// Apple's SQLite leaves these two out, and the cache's driver links to them.
// It never calls them; if it did, 1 is SQLITE_ERROR.
struct sqlite3;

int sqlite3_enable_load_extension(struct sqlite3 *db, int on) { return 1; }

int sqlite3_load_extension(struct sqlite3 *db, const char *file, const char *entry, char **error) { return 1; }
