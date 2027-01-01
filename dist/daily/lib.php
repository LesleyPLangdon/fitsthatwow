<?php
// Decides what is open. Everything lives in a private folder that browsers cannot open,
// so a page that is not out yet, or no longer out, cannot be reached by guessing its address.
date_default_timezone_set('America/New_York'); // a new fit unlocks at midnight here
const NAME = '/^[A-Za-z0-9_]+$/D';

function box() { return getenv('DAILY_DIR') ?: dirname(__DIR__, 3) . '/daily-private'; }
// DAILY_TODAY exists for the tests only; a visitor cannot set it.
function today() { return getenv('DAILY_TODAY') ?: date('Y-m-d'); }

/** This month so far and all of last month, oldest first. */
function open_days() {
  $file = box() . '/days.json';
  $all = is_file($file) ? json_decode(file_get_contents($file), true) : null;
  if (!is_array($all)) return [];
  $now = today();
  $from = date('Y-m-d', strtotime('-1 month', strtotime(substr($now, 0, 8) . '01 12:00')));
  $open = array_values(array_filter($all, fn($d) => $d['date'] <= $now && $d['date'] >= $from));
  // A printable is for its own day, so older days do not name theirs.
  return array_map(function ($d) use ($now) { if ($d['date'] !== $now) unset($d['print']); return $d; }, $open);
}
