<?php
// Hands out one file: art, thumb or mask of a fit that is open to color, or today's printable.
require __DIR__ . '/lib.php';
$kinds = ['art' => ['webp', 'image/webp'], 'thumb' => ['webp', 'image/webp'], 'mask' => ['png', 'image/png'], 'print' => ['pdf', 'application/pdf']];
$id = $_GET['id'] ?? '';
$kind = $_GET['kind'] ?? '';
$ok = false;
if (is_string($id) && is_string($kind) && preg_match(NAME, $id) && isset($kinds[$kind]))
  foreach (open_days() as $d) if ($id === ($kind === 'print' ? $d['print']['id'] ?? null : $d['fit'])) $ok = true;
$path = $ok ? box() . "/$kind/$id." . $kinds[$kind][0] : '';
if (!$ok || !is_file($path)) {
  http_response_code(404);
  header('Cache-Control: no-store');
  exit('Not available today');
}
header('Content-Type: ' . $kinds[$kind][1]);
header('Content-Length: ' . filesize($path));
header('X-Content-Type-Options: nosniff');
if ($kind === 'print') {
  header('Cache-Control: no-store');
  header('Content-Disposition: attachment; filename="Fits-That-Wow-' . today() . '.pdf"');
} else {
  header('Cache-Control: public, max-age=604800, no-transform'); // no-transform: a changed mask would paint the wrong areas
}
readfile($path);
