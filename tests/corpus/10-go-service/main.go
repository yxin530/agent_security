package main
func q(db *sql.DB, id string) {
  db.Query("SELECT * FROM users WHERE id = " + id)
}
func cors(w http.ResponseWriter) {
  w.Header().Set("Access-Control-Allow-Origin", "*")
}
