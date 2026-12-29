<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

$c = av_config();
if (!$c) { av_head(); echo av_page('<h1>Console sign-in</h1><p class="err" role="alert">Sign-in is not switched on yet. Please contact the website team.</p>'); exit; }

$secure = str_starts_with($c['origin'], 'https:');
$error = '';
$email = '';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
  $email = trim((string)($_POST['email'] ?? ''));
  $password = (string)($_POST['password'] ?? '');
  $csrf = (string)($_POST['csrf'] ?? '');
  if ($csrf === '' || !hash_equals((string)($_COOKIE['av_console_csrf'] ?? ''), $csrf)) {
    $error = 'This sign-in form expired. Please try again.';
  } elseif ($email === '' || $password === '') {
    $error = 'Enter your email and password.';
  } else {
    $key = $c['supabase_anon_key'];
    [$code, $session] = av_post_json($c['supabase_url'] . '/auth/v1/token?grant_type=password', ['apikey: ' . $key], ['email' => $email, 'password' => $password]);
    $jwt = is_array($session) ? (string)($session['access_token'] ?? '') : '';
    if ($code !== 200 || $jwt === '') {
      $error = $code === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : 'That email and password don\'t match.';
    } else {
      [$code2, $isAdmin] = av_post_json($c['supabase_url'] . '/rest/v1/rpc/is_admin', ['apikey: ' . $key, 'Authorization: Bearer ' . $jwt], []);
      if ($code2 === 200 && $isAdmin === true) {
        setcookie('av_console_csrf', '', ['expires' => time() - 3600, 'path' => '/cms-auth/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
        av_reply('success', ['token' => $c['content_token'], 'provider' => 'github'], $c['origin']);
      }
      $error = 'This account is not allowed to edit the website.';
    }
  }
}

$token = bin2hex(random_bytes(16));
setcookie('av_console_csrf', $token, ['expires' => time() + 1800, 'path' => '/cms-auth/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
av_head();
$e = htmlspecialchars($email, ENT_QUOTES);
echo av_page('<h1>Avardian Console</h1><p class="sub">Sign in with your admin email and password.</p>'
  . ($error !== '' ? '<p class="err" role="alert">' . htmlspecialchars($error) . '</p>' : '')
  . '<form method="post" action="auth.php"><input type="hidden" name="csrf" value="' . $token . '">'
  . '<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required value="' . $e . '"' . ($e === '' ? ' autofocus' : '') . '>'
  . '<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required' . ($e !== '' ? ' autofocus' : '') . '>'
  . '<button type="submit">Sign in</button></form>');
