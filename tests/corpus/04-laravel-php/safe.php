<?php
$stmt = $pdo->prepare("SELECT * FROM items WHERE id = ?");
$stmt->execute([$_GET["id"]]);
echo htmlspecialchars($_GET["name"], ENT_QUOTES, "UTF-8");
