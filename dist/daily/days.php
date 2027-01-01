<?php
// The days that are open. Nothing here mentions a later day.
require __DIR__ . '/lib.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');
echo json_encode(['today' => today(), 'days' => open_days()]);
