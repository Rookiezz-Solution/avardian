<?php
// Email + password sign-in for the Avardian console (Sveltia CMS), on Hostinger (PHP).
// The admin signs in with their Supabase account (must be listed in public.admins). On success the
// console receives the site's content key, so editors never need a GitHub account.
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

function av_head(): void {
  header('Content-Type: text/html; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Robots-Tag: noindex');
  header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
}

// Hands the result to the console window that opened this pop-up, using the console's handshake:
// the pop-up says "authorizing:github", the console echoes it, then the pop-up sends the result.
function av_reply(string $status, array $payload, string $origin): never {
  av_head();
  $flags = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES;
  $msg = json_encode('authorization:github:' . $status . ':' . json_encode($payload, JSON_UNESCAPED_SLASHES), $flags);
  $o = json_encode($origin, $flags);
  echo av_page('<p class="ok">Signed in. Opening the console…</p>')
    . "<script>(function(){var o=$o,m=$msg,w=window.opener;if(!w)return;"
    . "window.addEventListener('message',function(e){if(e.origin===o&&e.source===w&&e.data==='authorizing:github'){w.postMessage(m,o);}});"
    . "w.postMessage('authorizing:github',o);})();</script>";
  exit;
}

function av_page(string $inner): string {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    . '<meta name="robots" content="noindex"><title>Sign in · Avardian Console</title><style>'
    . '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 30% 10%,#1e2a8a,#0F1338 70%);font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#E6ECFF}'
    . '.card{width:min(380px,92vw);padding:2rem 1.6rem;border-radius:18px;background:rgba(255,255,255,.06);border:1px solid rgba(147,197,253,.22);box-shadow:0 30px 60px -30px #000}'
    . 'h1{margin:0 0 .25rem;font-size:1.35rem;color:#fff}p.sub{margin:0 0 1.4rem;color:#A9B6E0;font-size:.92rem}'
    . 'label{display:block;font-size:.85rem;margin:.9rem 0 .35rem;color:#C9D4F5}input{width:100%;height:46px;padding:0 .9rem;border-radius:10px;border:1px solid rgba(147,197,253,.35);background:rgba(15,19,56,.7);color:#fff;font:inherit}'
    . 'input:focus{outline:3px solid #7DD3FC;outline-offset:1px}button{margin-top:1.4rem;width:100%;height:48px;border:0;border-radius:12px;background:linear-gradient(135deg,#2563EB,#0EA5E9);color:#fff;font-family:inherit;font-size:1rem;font-weight:600;cursor:pointer}'
    . 'button:focus-visible{outline:3px solid #7DD3FC;outline-offset:3px}.err{margin:0 0 .4rem;padding:.65rem .8rem;border-radius:10px;background:rgba(239,68,68,.15);border:1px solid rgba(248,113,113,.45);color:#FECACA;font-size:.9rem}'
    . '.ok{margin:0;color:#BAE6FD}</style></head><body><main class="card">' . $inner . '</main></body></html>';
}
