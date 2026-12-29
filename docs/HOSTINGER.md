# Hosting on Hostinger (avardian.com)

The domain is registered at Squarespace and its A records point to Hostinger.
The main address is **https://avardian.com**; `www` and `http` redirect to it (see `src/htaccess.txt`,
published as `.htaccess`).

## How a change goes live
1. Someone saves in the console (or a developer pushes to `main`).
2. GitHub Actions (`.github/workflows/pages.yml`) builds the site and saves the finished files to the
   **`live`** branch. Only real changes make a new commit.
3. The push to `live` calls Hostinger's deploy webhook, and Hostinger pulls `live` into `public_html`.
   About two minutes in all. No Hostinger password is stored on GitHub.

## One-time setup

### 1. Hostinger Git deployment
After the first build has created the `live` branch:
1. hPanel → **Websites → avardian.com → Advanced → Git**.
2. Repository: `https://github.com/Rookiezz-Solution/avardian.git`, Branch: `live`, Directory: leave empty
   (installs into `public_html`). Hostinger may ask for `public_html` to be emptied first (delete its
   default files in File Manager).
3. **Create**, then **Deploy** once.
4. Turn on **Auto Deployment** and copy the **Webhook URL**. In GitHub: repository **Settings → Webhooks →
   Add webhook**, paste it as Payload URL, content type `application/json`, "Just the push event", **Add**.

### 2. Console content key (private, on Hostinger only)
The console saves through a GitHub fine-grained token (resource owner `Rookiezz-Solution`, only `avardian`,
**Contents: Read and write**). It is never in the repository. In hPanel **File Manager**, go to the folder
that contains `public_html` (one level up) and create **`avardian-console-config.php`**:

```php
<?php return ['content_token' => 'github_pat_...'];
```

Because it sits outside `public_html`, the web cannot reach it, and deployments never touch it.
To replace an expired token, edit this one line.

## SSL
hPanel → **Security → SSL**: free certificate for avardian.com (and www), with **Force HTTPS** on.
