<?php
// Shared helpers for the Avardian Console API (api.php), on Hostinger (PHP).
// Admins sign in with their Supabase account (must be listed in public.admins).
// The content key is in avardian-console-config.php next to public_html (never in the repository).
declare(strict_types=1);

function av_config(): ?array {
  // Public settings (Supabase address and public key) are written into site.php at build time.
  $site = is_file(__DIR__ . '/site.php') ? require __DIR__ . '/site.php' : [];
  // The private content key lives in a file created once on Hostinger, outside public_html.
  $private = [];
  foreach ([dirname(__DIR__, 2) . '/avardian-console-config.php', __DIR__ . '/config.php'] as $file) {
    if (is_file($file)) { $private = require $file; break; }
  }
  $c = array_merge(is_array($site) ? $site : [], is_array($private) ? $private : []);
  if (empty($c['content_token']) || empty($c['supabase_url']) || empty($c['supabase_anon_key'])) return null;
  $c['origin'] = rtrim($c['origin'] ?? 'https://avardian.com', '/');
  $c['supabase_url'] = rtrim($c['supabase_url'], '/');
  return $c;
}

function av_post_json(string $url, array $headers, array $body): array {
  $ch = curl_init($url);
  curl_setopt_array($ch, [
    CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20,
    CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json', 'Accept: application/json'], $headers),
    CURLOPT_POSTFIELDS => json_encode($body ?: new stdClass()),
  ]);
  $res = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  return [$code, is_string($res) ? json_decode($res, true) : null];
}
