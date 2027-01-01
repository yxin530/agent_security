<?php
header("Access-Control-Allow-Origin: *");
$res = mysqli_query($conn, "SELECT * FROM items WHERE id=" . $_GET["id"]);
echo "Hello " . $_GET["name"];
