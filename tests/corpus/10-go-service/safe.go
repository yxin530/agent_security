package main
func qSafe(db *sql.DB, id string) {
  db.Query("SELECT * FROM users WHERE id = $1", id)
}
