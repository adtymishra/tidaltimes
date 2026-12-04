# TidalTimes — Maritime News Portal (MySQL edition)

A responsive maritime-news website with an Express backend, XAMPP MySQL database, newsletter signup and protected editorial dashboard.

## Requirements
- Node.js 20 or newer (Node.js 24 LTS recommended)
- XAMPP with MySQL/MariaDB
- npm

## 1. Start MySQL in XAMPP
1. Open the XAMPP Control Panel.
2. Click **Start** beside **MySQL**. Apache is not required for this Node.js app.
3. Open `http://localhost/phpmyadmin`.
4. Select the **SQL** tab, paste the contents of `database.sql`, and click **Go**. This creates the `tidaltimes` database.

## 2. Configure the project
1. Open this project folder in VS Code.
2. Copy `.env.example` to a new file named `.env` in the same folder.
3. For a default local XAMPP setup, keep `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=root`, `DB_PASSWORD=` and `DB_NAME=tidaltimes`.
4. Set `SESSION_SECRET` to a random value with at least 32 characters.
5. Change `ADMIN_EMAIL` and `ADMIN_PASSWORD` to your own unique credentials. Never share or upload `.env`.

If you have set a MySQL root password in XAMPP, put it after `DB_PASSWORD=`.

## 3. Install packages and run
In the VS Code terminal, run:

```bash
npm install
npm run dev
```

Open:
- Website: `http://localhost:3000`
- Admin panel: `http://localhost:3000/admin.html`
- API health check: `http://localhost:3000/api/health`

Keep the terminal and XAMPP MySQL running while using the site. On first start, the server creates the required MySQL tables, creates the admin account, and inserts three demo articles.

## Main features
- Responsive homepage, category navigation, lead story and latest headlines
- Article feed API and category filtering
- Newsletter email capture in MySQL
- Admin sign-in, create story and delete story
- Password hashing with bcrypt
- MySQL-backed session storage
- Session cookies marked HttpOnly and SameSite Strict
- CSRF token checks on state-changing admin actions
- Helmet security headers, login/newsletter rate limits and input validation

## API routes
- `GET /api/health`
- `GET /api/articles`
- `GET /api/articles?category=Shipping`
- `GET /api/articles/:slug`
- `POST /api/newsletter`
- `GET /api/admin/csrf`
- `POST /api/admin/login`
- `POST /api/admin/logout`
- `GET /api/admin/me`
- `GET /api/admin/articles`
- `POST /api/admin/articles`
- `DELETE /api/admin/articles/:id`

## Before production
This is a learning starter, not a security audit or a guarantee of production security. Before publishing publicly, use HTTPS, a dedicated least-privilege MySQL account (not root), strong secrets, secure backups, email confirmation and unsubscribe handling, a privacy policy, monitoring, database migrations and security testing.
