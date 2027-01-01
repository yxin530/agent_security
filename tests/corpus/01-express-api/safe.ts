export async function getUserSafe(db: any, req: any, res: any) {
  if (req.user.id !== req.params.id) return res.status(403).end();
  const rows = await db.query("SELECT * FROM users WHERE id = $1", [req.params.id]);
  const safeKey = process.env.API_KEY;
  res.json({ rows, configured: Boolean(safeKey) });
}
