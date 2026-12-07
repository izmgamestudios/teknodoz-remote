# remote.ortakofis.org (Cloudflare Worker `teknodoz-remote`)

Landing page, megamenu, downloads (`/dl/windows`, `/dl/android`), update manifest (`/api/update`),
and the branded browser client (`/web/` shell + `/web/app/` → web client via tunnel `remote-web.ortakofis.org`).

- Releases: newest `td-N` release on this repo with exe/apk assets, otherwise upstream RustDesk.
- Contact links (footer + WhatsApp button) are read from Worker variables `CONTACT_EMAIL`, `CONTACT_PHONE`,
  `CONTACT_WHATSAPP` (digits, e.g. 90…); unset ones are hidden.

Deploy: otomatik — `teknodoz` dalına `deploy/remote-landing/**` push edilince `.github/workflows/landing-deploy.yml` çalışır (repo secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`). Elle: `cd deploy/remote-landing && npx wrangler deploy` (ayarlar `wrangler.toml`).


