public class Safe {
  void run(Connection c, String id) throws Exception {
    PreparedStatement ps = c.prepareStatement("SELECT * FROM users WHERE id = ?");
    ps.setString(1, id);
    ps.executeQuery();
  }
}
