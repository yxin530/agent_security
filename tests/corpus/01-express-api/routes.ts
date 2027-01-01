const apiKey = "FAKE_API_KEY_9876543210abcdef";
export async function getUser(db: any, req: any, res: any) {
  const q = "SELECT * FROM users WHERE id = " + req.params.id;
  const rows = await db.query(q);
  res.send("<div>" + req.query.name + "</div>");
}
