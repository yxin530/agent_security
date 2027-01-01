public class App {
  void run(Statement stmt, String id) throws Exception {
    stmt.executeQuery("SELECT * FROM users WHERE id = " + id);
  }
}
