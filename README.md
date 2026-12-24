# Clublibrary – Student Clubs & Project Teams Social Platform

Clublibrary is a social media web and mobile application for university student clubs and project teams. It gives students a single place to discover clubs and teams, follow their activity, and stay informed about the events, lectures, and meetings happening on campus. Captains and managers get tools to organize their members, publish events, and share updates through posts.

Course project for **BLG411E Software Engineering**, Istanbul Technical University.

## Team – Al-ı Memnu

All members work as full-stack developers and take part in every phase of the project (requirements, design, development, testing, and documentation). In addition, each member leads one area of the project.

| Member            | Student ID | Development role     | Management role                                                                                                                                                            |
| ----------------- | ---------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Melih Kart        | 150200701  | Full-Stack Developer | Project Manager – planning, scheduling, task tracking, risk management, team coordination, GitHub repository management, React Native mobile application                   |
| Beyza Arısan      | 150230069  | Full-Stack Developer | Backend Lead – Flask REST API, database design, system architecture, deployment, Software Design Report                                                                    |
| Eslem Azra Yılmaz | 150220110  | Full-Stack Developer | Frontend Lead – Next.js interface, UI/UX design, reusable components, responsive layouts                                                                                   |
| Yusuf Erdem Cıdık | 040230205  | Full-Stack Developer | Requirements and QA Lead – requirement gathering, testing, Requirement Specification, Requirement Analysis and Software Test Reports, communication with the Product Owner |

## Technology Stack

- **Backend:** Python, Flask (REST API), TiDB Cloud (MySQL-compatible), SQLAlchemy (Flask-SQLAlchemy) + Flask-Migrate, Flask-JWT-Extended + bcrypt, Cloudinary
- **Frontend:** Next.js with TypeScript, Tailwind CSS, shadcn/ui
- **Mobile:** React Native with Expo (TypeScript), for Android and iOS
- **Hosting:** Vercel (API and web app as two separate projects)

## Repository Structure

| Folder      | Contents                                                                            |
| ----------- | ----------------------------------------------------------------------------------- |
| `backend/`  | Flask REST API, database migrations (`migrations/`) and helper scripts (`scripts/`) |
| `frontend/` | Next.js web application                                                             |
| `mobile/`   | React Native (Expo) mobile application                                              |
| `docs/`     | Project documents (charter, project plan, requirements, design, [API reference](docs/API.md)) |
| `tests/`    | Backend tests (pytest)                                                                        |

## API Documentation

All `/api/*` REST endpoints, authentication and role rules, pagination, error formats, and Cloudinary signed upload policies are documented in [docs/API.md](docs/API.md).

## Deployment

The backend and the web app run only on Vercel, as two separate projects:

| Vercel project    | App              | URL                                                         |
| ----------------- | ---------------- | ----------------------------------------------------------- |
| `clublibrary-api` | Flask backend    | https://clublibrary-api.vercel.app/api/health (health check) |
| `clublibrary-web` | Next.js frontend | https://clublibrary-web.vercel.app                          |

- The API has no page of its own: the web app calls it at `https://clublibrary-api.vercel.app/api`, and the root URL returns 404. https://clublibrary-api.vercel.app/api/health/db also checks the database connection.
- The API project installs `backend/requirements.txt` on every deploy, so that file lists only what the API needs at runtime. Test tools go in `backend/requirements-dev.txt`.

## Database Migrations and Demo Data

Vercel does not change the database. After a change to the models, apply the migrations to TiDB Cloud from your own computer. Copy `backend/.env.example` to `backend/.env` and fill in the production values, then:

```powershell
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
flask --app app db upgrade
python scripts/seed.py
```

`python scripts/check_services.py` checks that the database, Cloudinary and Gmail credentials in `backend/.env` work.

The seed script can be run again safely; it only adds what is missing. Every demo account uses the password `Clublibrary123!`. The Platform Administrator is `admin@itu.edu.tr`; the other accounts are listed in `backend/scripts/seed.py`.

## Tests

The tests use a temporary SQLite database, so they need no `.env` and send no e-mail. From the repository root, with the backend virtual environment active:

```powershell
pip install -r backend/requirements-dev.txt
python -m pytest tests
```

The tests of the website (`frontend/__tests__`) answer every request themselves, so they reach no server:

```powershell
cd frontend
npm install
npm test
```

## Environment Variables

### Backend (Vercel project `clublibrary-api`; also `backend/.env` for migrations)

| Variable                         | Purpose                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `SECRET_KEY`                     | Signs e-mail verification and password-reset tokens. Use a long random string (at least 32 characters). |
| `JWT_SECRET_KEY`                 | Signs login tokens. Optional; defaults to `SECRET_KEY`.                                                 |
| `DATABASE_URL`                   | TiDB Cloud connection string (`mysql+pymysql://...`).                                                   |
| `APP_API_URL`                    | Public base URL of the API, without `/api`. Not used in e-mails any more; may be left out.              |
| `APP_WEB_URL`                    | Public base URL of the web app. Used in the e-mail verification and password-reset links.               |
| `CORS_ORIGINS`                   | Comma-separated origins allowed to call the API (web app, Expo web).                                    |
| `CLOUDINARY_URL`                 | Cloudinary credentials for photo and video uploads.                                                     |
| `MAIL_SERVER`, `MAIL_PORT`       | SMTP server (Gmail: `smtp.gmail.com`, `587`).                                                           |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | Gmail address and its 16-character App Password (not the account password).                             |
| `MAIL_DEFAULT_SENDER`            | "From" header of outgoing e-mail. Defaults to `MAIL_USERNAME`.                                          |
| `MAIL_SUPPRESS_SEND`             | `true` writes e-mails to the log instead of sending them. Leave `false` in production.                  |

Production values: `APP_API_URL=https://clublibrary-api.vercel.app`, `APP_WEB_URL=https://clublibrary-web.vercel.app`, and `CORS_ORIGINS=https://clublibrary-web.vercel.app,http://localhost:3000,http://localhost:8081` (the live web app, plus `npm run dev` and Expo web on your computer). These belong on the API project; setting them on the web project has no effect.

### Frontend (Vercel project `clublibrary-web`)

| Variable               | Purpose                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`  | Base URL of the API, including `/api`. Production: `https://clublibrary-api.vercel.app/api`. |
| `NEXT_PUBLIC_USE_MOCK` | `true` uses fake API answers, so no backend is needed.                                       |

To run the web app with `npm run dev`, copy `frontend/.env.example` to `frontend/.env.local`. It uses the deployed API, so no backend or database is needed on your computer.

`NEXT_PUBLIC_*` values are built into the page, so they are visible to users. Never put secrets in them.
