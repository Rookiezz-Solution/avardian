<?php
// Avardian Console API (the console page is /admin/).
// Sign-in: admin email + password checked against Supabase (the account must be in public.admins).
// Content: the site's files are read and saved through this script, using the content key kept on Hostinger
// in avardian-console-config.php next to public_html. Each save rebuilds the site in about two minutes.
// Editors never see or need the storage account; the key never leaves the server.
declare(strict_types=1);
// never show PHP errors to visitors
ini_set('display_errors', '0');
ini_set('log_errors', '1');
header_remove('X-Powered-By');
require __DIR__ . '/lib.php';

const AV_REPO = 'Rookiezz-Solution/avardian';
const AV_BRANCH = 'main';
const AV_SESSION_HOURS = 8;
// Only these paths can be read or written from the console
// (uploads are added only through the upload action, which checks the file type)
const AV_PATHS = '#^(src/_data/(legal/)?[a-z0-9_-]+\.json|src/(news|blog)/[a-z0-9-]+\.md)$#';
const AV_FOLDERS = ['src/news', 'src/blog'];
// SVG is not accepted: it can carry scripts
const AV_UPLOAD_TYPES = ['jpg','jpeg','png','webp','gif','avif','pdf','doc','docx','xls','xlsx','ppt','pptx','zip','mp4','webm','txt','csv'];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');

function out(int $code, array $body): never { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_SLASHES); exit; }

$c = av_config();
if (!$c) out(503, ['error' => 'Sign-in is not switched on yet. Please contact the website team.']);
$secure = str_starts_with($c['origin'], 'https:');

session_name('av_console');
session_set_cookie_params(['lifetime' => 0, 'path' => '/cms-auth/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
session_start();

$action = (string)($_GET['a'] ?? '');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$raw = file_get_contents('php://input');
$in = $raw ? (json_decode($raw, true) ?: []) : [];

// The console sends every request from avardian.com itself
$from = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($method !== 'GET' && $from !== '' && rtrim($from, '/') !== $c['origin']) out(403, ['error' => 'Wrong origin.']);

function supa(array $c, string $path, array $body, ?string $jwt = null): array {
  $h = ['apikey: ' . $c['supabase_anon_key']];
  if ($jwt) $h[] = 'Authorization: Bearer ' . $jwt;
  return av_post_json($c['supabase_url'] . $path, $h, $body);
}

// Sign-in attempts: at most 8 per 15 minutes from one address, and 8 per 15 minutes for one email
function too_many(string $key, int $max = 8, int $window = 900): bool {
  $dir = sys_get_temp_dir() . '/av-console-limits';
  if (!is_dir($dir)) @mkdir($dir, 0700, true);
  $file = $dir . '/' . hash('sha256', $key);
  $now = time();
  $hits = is_file($file) ? array_filter(array_map('intval', explode(',', (string)@file_get_contents($file))), fn($t) => $t > $now - $window) : [];
  return count($hits) >= $max;
}
function note_attempt(string $key, int $window = 900): void {
  $dir = sys_get_temp_dir() . '/av-console-limits';
  if (!is_dir($dir)) @mkdir($dir, 0700, true);
  $file = $dir . '/' . hash('sha256', $key);
  $now = time();
  $hits = is_file($file) ? array_filter(array_map('intval', explode(',', (string)@file_get_contents($file))), fn($t) => $t > $now - $window) : [];
  $hits[] = $now;
  @file_put_contents($file, implode(',', $hits), LOCK_EX);
}
function clear_attempts(string $key): void { @unlink(sys_get_temp_dir() . '/av-console-limits/' . hash('sha256', $key)); }

function signed_in(): bool {
  $ok = !empty($_SESSION['email']) && (int)($_SESSION['until'] ?? 0) > time() && (int)($_SESSION['seen'] ?? time()) > time() - 7200;
  if ($ok) $_SESSION['seen'] = time();   // 2 hours without activity also ends the session
  return $ok;
}

function need_session(): void {
  if (!signed_in()) out(401, ['error' => 'Please sign in again.']);
  if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET' && !hash_equals((string)($_SESSION['csrf'] ?? ''), (string)($_SERVER['HTTP_X_AV_CSRF'] ?? ''))) out(403, ['error' => 'Please reload the console.']);
}

// A Supabase access token for the admin's own data (subscribers, consents), refreshed when close to expiry
function data_token(array $c): ?array {
  if ((int)($_SESSION['sb_exp'] ?? 0) - 120 > time()) return ['token' => $_SESSION['sb_token'], 'expires' => (int)$_SESSION['sb_exp']];
  [$code, $s] = supa($c, '/auth/v1/token?grant_type=refresh_token', ['refresh_token' => (string)($_SESSION['sb_refresh'] ?? '')]);
  if ($code !== 200 || empty($s['access_token'])) return null;
  $_SESSION['sb_token'] = $s['access_token'];
  $_SESSION['sb_refresh'] = $s['refresh_token'] ?? $_SESSION['sb_refresh'];
  $_SESSION['sb_exp'] = time() + (int)($s['expires_in'] ?? 3600);
  return ['token' => $_SESSION['sb_token'], 'expires' => (int)$_SESSION['sb_exp']];
}

function gh(array $c, string $method, string $path, ?array $body = null): array {
  $ch = curl_init(rtrim($c['github_api'] ?? 'https://api.github.com', '/') . '/repos/' . AV_REPO . $path);
  $opts = [
    CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 40,
    CURLOPT_HTTPHEADER => ['Accept: application/vnd.github+json', 'Authorization: Bearer ' . $c['content_token'], 'User-Agent: avardian-console', 'X-GitHub-Api-Version: 2022-11-28', 'Content-Type: application/json'],
  ];
  if ($body !== null) $opts[CURLOPT_POSTFIELDS] = json_encode($body, JSON_UNESCAPED_SLASHES);
  curl_setopt_array($ch, $opts);
  $res = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  return [$code, is_string($res) ? json_decode($res, true) : null];
}

function check_path(string $p): string {
  if (!preg_match(AV_PATHS, $p) || str_contains($p, '..')) out(400, ['error' => 'That file cannot be edited here.']);
  return $p;
}

function who(): string { return (string)$_SESSION['email']; }

switch ($action) {
  case 'login':
    if ($method !== 'POST') out(405, ['error' => 'Use POST.']);
    $email = trim((string)($in['email'] ?? ''));
    $password = (string)($in['password'] ?? '');
    if ($email === '' || $password === '') out(400, ['error' => 'Enter your email and password.']);
    if (strlen($email) > 254 || strlen($password) > 200) out(400, ['error' => "That email and password don't match."]);
    $ipKey = 'ip:' . ($_SERVER['REMOTE_ADDR'] ?? ''); $emKey = 'em:' . strtolower($email);
    if (too_many($ipKey) || too_many($emKey)) out(429, ['error' => 'Too many attempts. Please wait 15 minutes and try again.']);
    [$code, $s] = supa($c, '/auth/v1/token?grant_type=password', ['email' => $email, 'password' => $password]);
    $jwt = is_array($s) ? (string)($s['access_token'] ?? '') : '';
    if ($code !== 200 || $jwt === '') { note_attempt($ipKey); note_attempt($emKey); }
    if ($code !== 200 || $jwt === '') out($code === 429 ? 429 : 401, ['error' => $code === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : "That email and password don't match."]);
    [$code2, $isAdmin] = supa($c, '/rest/v1/rpc/is_admin', [], $jwt);
    if ($code2 !== 200 || $isAdmin !== true) { note_attempt($ipKey); note_attempt($emKey); out(403, ['error' => 'This account is not allowed to use the console.']); }
    clear_attempts($emKey);
    session_regenerate_id(true);
    $_SESSION = [
      'email' => (string)($s['user']['email'] ?? $email), 'until' => time() + AV_SESSION_HOURS * 3600, 'csrf' => bin2hex(random_bytes(16)),
      'sb_token' => $jwt, 'sb_refresh' => (string)($s['refresh_token'] ?? ''), 'sb_exp' => time() + (int)($s['expires_in'] ?? 3600),
    ];
    // fall through to report the session
  case 'me':
    if (!signed_in()) out(200, ['signedIn' => false]);
    $t = data_token($c);
    out(200, ['signedIn' => true, 'email' => who(), 'csrf' => $_SESSION['csrf'], 'data' => $t, 'supabaseUrl' => $c['supabase_url'], 'anonKey' => $c['supabase_anon_key']]);

  case 'logout':
    $_SESSION = [];
    session_destroy();
    out(200, ['ok' => true]);

  case 'token':
    need_session();
    $t = data_token($c);
    if (!$t) out(401, ['error' => 'Please sign in again.']);
    out(200, $t);

  case 'get':
    need_session();
    $p = check_path((string)($_GET['path'] ?? ''));
    [$code, $f] = gh($c, 'GET', '/contents/' . $p . '?ref=' . AV_BRANCH);
    if ($code === 404) out(404, ['error' => 'Not found.']);
    if ($code !== 200 || !isset($f['content'])) out(502, ['error' => 'Could not load the file. Please try again.']);
    out(200, ['path' => $p, 'sha' => $f['sha'], 'content' => base64_decode(str_replace("\n", '', $f['content']))]);

  case 'list':
    need_session();
    $folder = (string)($_GET['folder'] ?? '');
    if (!in_array($folder, AV_FOLDERS, true)) out(400, ['error' => 'Unknown folder.']);
    [$code, $items] = gh($c, 'GET', '/contents/' . $folder . '?ref=' . AV_BRANCH);
    if ($code !== 200 || !is_array($items)) out(502, ['error' => 'Could not load the list. Please try again.']);
    $files = array_values(array_map(fn($i) => ['path' => $i['path'], 'name' => $i['name'], 'sha' => $i['sha']], array_filter($items, fn($i) => ($i['type'] ?? '') === 'file' && str_ends_with($i['name'], '.md'))));
    out(200, ['files' => $files]);

  case 'save':
    need_session();
    if ($method !== 'POST') out(405, ['error' => 'Use POST.']);
    $p = check_path((string)($in['path'] ?? ''));
    $content = (string)($in['content'] ?? '');
    if (strlen($content) > 2 * 1024 * 1024) out(400, ['error' => 'That is too large to save.']);
    if (str_ends_with($p, '.json') && json_decode($content) === null) out(400, ['error' => 'The content is not valid.']);
    $body = ['message' => 'Console: update ' . basename($p) . ' (' . who() . ')', 'content' => base64_encode($content), 'branch' => AV_BRANCH];
    if (!empty($in['sha'])) $body['sha'] = (string)$in['sha'];
    [$code, $r] = gh($c, 'PUT', '/contents/' . $p, $body);
    if ($code === 409 || $code === 422) out(409, ['error' => 'Someone else saved this in the meantime. Reload it and make your change again.']);
    if ($code !== 200 && $code !== 201) out(502, ['error' => 'Could not save. Please try again.']);
    out(200, ['sha' => $r['content']['sha'] ?? null]);

  case 'delete':
    need_session();
    if ($method !== 'POST') out(405, ['error' => 'Use POST.']);
    $p = check_path((string)($in['path'] ?? ''));
    if (!preg_match('#^src/(news|blog)/#', $p)) out(400, ['error' => 'Only posts can be deleted.']);
    [$code] = gh($c, 'DELETE', '/contents/' . $p, ['message' => 'Console: delete ' . basename($p) . ' (' . who() . ')', 'sha' => (string)($in['sha'] ?? ''), 'branch' => AV_BRANCH]);
    if ($code !== 200) out(502, ['error' => 'Could not delete. Please try again.']);
    out(200, ['ok' => true]);

  case 'upload':
    need_session();
    if ($method !== 'POST' || empty($_FILES['file']) || ($_FILES['file']['error'] ?? 1) !== UPLOAD_ERR_OK) out(400, ['error' => 'Choose a file to upload.']);
    $f = $_FILES['file'];
    if ($f['size'] > 20 * 1024 * 1024) out(400, ['error' => 'Files must be under 20 MB.']);
    $name = strtolower((string)$f['name']);
    $ext = pathinfo($name, PATHINFO_EXTENSION);
    if (!in_array($ext, AV_UPLOAD_TYPES, true)) out(400, ['error' => 'This file type is not allowed.']);
    // the file's real contents must match its extension (a renamed script is refused)
    $mime = function_exists('finfo_open') ? (string)finfo_file(finfo_open(FILEINFO_MIME_TYPE), $f['tmp_name']) : '';
    $want = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif', 'avif' => 'image/avif', 'pdf' => 'application/pdf', 'mp4' => 'video/mp4', 'webm' => 'video/webm'];
    if ($mime !== '' && isset($want[$ext]) && $mime !== $want[$ext]) out(400, ['error' => 'This file does not look like a .' . $ext . ' file.']);
    if ($mime !== '' && preg_match('#(php|x-httpd|javascript|html|x-sh|x-executable|x-msdownload)#i', $mime)) out(400, ['error' => 'This file type is not allowed.']);
    $base = trim(preg_replace('/[^a-z0-9]+/', '-', pathinfo($name, PATHINFO_FILENAME)), '-') ?: 'file';
    $p = 'src/assets/uploads/' . substr($base, 0, 60) . '-' . substr(bin2hex(random_bytes(3)), 0, 6) . '.' . $ext;
    [$code] = gh($c, 'PUT', '/contents/' . $p, ['message' => 'Console: upload ' . basename($p) . ' (' . who() . ')', 'content' => base64_encode((string)file_get_contents($f['tmp_name'])), 'branch' => AV_BRANCH]);
    if ($code !== 201 && $code !== 200) out(502, ['error' => 'Could not upload. Please try again.']);
    out(200, ['url' => '/' . substr($p, 4)]);

  case 'status':
    need_session();
    [$code, $r] = gh($c, 'GET', '/actions/runs?branch=' . AV_BRANCH . '&per_page=1');
    $run = ($code === 200 && !empty($r['workflow_runs'])) ? $r['workflow_runs'][0] : null;
    out(200, ['run' => $run ? ['status' => $run['status'], 'conclusion' => $run['conclusion'], 'started' => $run['run_started_at'] ?? $run['created_at'], 'title' => $run['display_title'] ?? ''] : null]);

  default:
    out(404, ['error' => 'Unknown action.']);
}
