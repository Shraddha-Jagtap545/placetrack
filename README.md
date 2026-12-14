# PlaceTrack – Campus Placement Management API

PlaceTrack is a REST API that a college placement cell can use to run campus recruitment: coordinators post
placement drives, students apply, and coordinators move each application through the hiring process and track results.

I built it from my experience as a **Training & Placement Cell student coordinator**, where drives, eligibility
rules and application status were tracked by hand in spreadsheets and WhatsApp groups.

## What it does
- **Accounts and roles:** students and coordinators sign up and log in with JWT authentication. Coordinator accounts need an invite code, so nobody can make themselves a coordinator.
- **Student profiles:** CGPA, branch and graduation year.
- **Companies and drives:** coordinators add companies and post drives with a role, package, minimum CGPA, allowed branches and a deadline.
- **Smart applying:** a student can only apply if the deadline has not passed, their CGPA meets the minimum, and their branch is allowed. If not, the API lists every reason. Duplicate applications are blocked.
- **Hiring workflow:** `applied → shortlisted → interviewed → selected`, with rejection possible at any open stage. Illegal jumps (for example `applied → selected`) are refused.
- **Search:** filter drives by branch, minimum package, company, keyword or open deadline, with pagination.
- **Stats for coordinators:** applications per status and the selection rate for each drive.

## Web interface
A lightweight single-page app (plain HTML, CSS and JavaScript, no build step) is served by the same Express server.
- **Students:** register and log in, fill in their profile, browse and search drives, apply with one click (if they are not eligible, the reasons are shown on the card), and follow the status of their applications.
- **Coordinators:** add companies, post drives, see every applicant with CGPA and branch, move applications through the hiring stages with one-click buttons, and watch live stats and the selection rate.  

## API
| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Create an account |
| POST | `/auth/login` | public | Log in and receive a JWT |
| GET | `/me` | any user | Current user |
| GET / PUT | `/students/me` | student | View or save the student profile |
| GET / POST | `/companies` | any user / coordinator | List or add companies |
| GET | `/drives` | any user | Search drives (`branch`, `minPackage`, `companyId`, `q`, `openOnly`, `page`, `limit`) |
| POST | `/drives` | coordinator | Create a drive |
| GET | `/drives/:id` | any user | Drive details |
| POST | `/drives/:id/apply` | student | Apply to a drive |
| GET | `/drives/:id/applications` | coordinator | See applicants and their profiles |
| GET | `/drives/:id/stats` | coordinator | Status counts and selection rate |
| GET | `/applications/me` | student | My applications |
| PATCH | `/applications/:id/status` | coordinator | Move an application to the next stage |
| GET | `/health` | public | Health check |

All errors use one format: `{ "error": { "code": "...", "message": "...", "details": ... } }`
with proper status codes (400 validation, 401 not logged in, 403 wrong role, 404, 409 duplicate, 422 business-rule violation).

## Design decisions
- **Layered structure.** Routes only handle HTTP. Business rules live in plain functions and services, and the database sits behind repository interfaces. That is why the rules can be tested without a server or a database.
- **Two repository implementations.** PostgreSQL for the real app and an in-memory version for tests.
- **Rules enforced twice.** The service checks duplicates and eligibility for clear messages, and the database also has `UNIQUE (drive_id, student_id)` and `CHECK` constraints, so concurrent requests cannot create bad data.
- **Validation at the edge.** Every request body, query string and id is validated with Zod, so bad input becomes a clear 400 instead of a database error.
- **Security basics.** Passwords hashed with bcrypt, JWTs with an expiry and a fixed algorithm, parameterised SQL only, a login error that does not reveal whether the email exists, `helmet` headers and a request size limit.

## Project structure
```
src/
├── domain/         # types, errors and pure business rules (eligibility, status workflow)
├── repositories/   # interfaces, PostgreSQL implementation, in-memory implementation
├── services/       # auth, students, drives, applications
├── http/           # Express app, routes, middleware, Zod schemas
├── config.ts       # environment settings with early, clear errors
├── infra.ts        # bcrypt and JWT adapters
└── server.ts       # wires everything together
sql/schema.sql      # database tables, constraints and indexes
tests/              # Jest tests
```

## Testing
43 automated tests with Jest and Supertest:
- the eligibility rules and status workflow
- every service, including filters, pagination and stats
- request validation
- the HTTP API end to end (login, roles, the full apply-to-selected flow, error responses)

## Tech stack
Node.js, TypeScript, Express, PostgreSQL, Zod, JWT, bcrypt, Docker and Docker Compose, Jest, Supertest, GitHub Actions

## Getting started
```bash
npm install
cp .env.example .env        # then edit the values
docker compose up -d db     # starts PostgreSQL and creates the tables
npm run dev                 # API on http://localhost:3000
npm test
```
To run the API and the database together in Docker: `docker compose up --build`

## Ideas for next steps
- Redis caching for the drive list
- Rate limiting on login
- Email notifications when a status changes
- OpenAPI/Swagger documentation
