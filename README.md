# PlaceTrack – Campus Placement Management System

PlaceTrack is a REST API with a web interface that a college placement cell can use to run campus recruitment:
coordinators post placement drives, students apply, and coordinators move each application through the hiring
process and track results.

I built it from my experience as a **Training & Placement Cell student coordinator**, where drives, eligibility
rules and application status were tracked by hand in spreadsheets and WhatsApp groups.

## What it does
- **Accounts and roles:** students and coordinators sign up and log in with JWT authentication. Coordinator accounts need an invite code, so nobody can make themselves a coordinator.
- **Student profiles:** CGPA, branch and graduation year.
- **Companies and drives:** coordinators add companies and post drives with a role, package, minimum CGPA, allowed branches and a deadline.
- **Smart applying:** a student can only apply if the deadline has not passed, their CGPA meets the minimum, and their branch is allowed. If not, every reason is listed. Duplicate applications are blocked.
- **Hiring workflow:** `applied → shortlisted → interviewed → selected`, with rejection possible at any open stage. Illegal jumps (for example `applied → selected`) are refused.
- **Search:** filter drives by branch, minimum package, company, keyword or open deadline, with pagination.
- **Stats for coordinators:** applications per status and the selection rate for each drive.

## Web interface
A lightweight single-page app (plain HTML, CSS and JavaScript, no build step) is served by the same Express server.
- **Students:** register and log in, fill in their profile, browse and search drives, apply with one click (if they are not eligible, the reasons are shown on the card), and follow the status of their applications.
- **Coordinators:** add companies, post drives, see every applicant with CGPA and branch, move applications through the hiring stages with one-click buttons, and watch live stats and the selection rate.
- Responsive layout, toast notifications, and all user text is inserted safely, so a name like `<b>x</b>` is shown as text and never runs as HTML.

## Output

### Starting the app in demo mode
```
> placetrack@1.0.0 dev:demo
> tsx src/demo.ts

DEMO MODE: data is kept in memory and disappears when the server stops.
  Coordinator: coordinator@demo.edu / demo12345
  Students:    asha@demo.edu, rohan@demo.edu, sneha@demo.edu, aditya@demo.edu / demo12345

PlaceTrack listening on http://localhost:3000
```

### Student view (logged in as Asha Patil, CSE, CGPA 8.4)

**Drives page**

| Role | Company | Package | Min CGPA | Branches | Asha sees |
|---|---|---|---|---|---|
| Embedded Systems Engineer | Umbrella Labs | 9 LPA | 7 | ECE, EEE | Apply button |
| Backend Engineer | Acme Corp | 12 LPA | 7.5 | CSE, IT | Your application: **Interview** |
| Data Analyst | Globex | 8 LPA | 7 | CSE, IT, ECE | Your application: **Applied** |
| QA Engineer | Initech | 5 LPA | 6 | All | Apply button |
| ML Engineer | Acme Corp | 18 LPA | 8.5 | CSE | Apply button |

Drives are listed with the nearest deadline first. Deadlines in the demo data are set relative to the day the server starts.

**Applying to a drive she is not eligible for (ML Engineer)** shows this message on the card:

> You cannot apply yet:
> - CGPA 8.4 is below the minimum of 8.5

**My applications page**

| Role | Company | Status |
|---|---|---|
| Backend Engineer | Acme Corp | Interview |
| Data Analyst | Globex | Applied |

### Coordinator view (logged in as Priya Deshmukh)

**Backend Engineer at Acme Corp**, 12 LPA, minimum CGPA 7.5, branches CSE and IT

| Applicants | Applied | Shortlisted | Interview | Selected | Rejected | Selection rate |
|---|---|---|---|---|---|---|
| 3 | 0 | 1 | 1 | 1 | 0 | 33.3% |

| Student | CGPA | Branch | Status | Actions |
|---|---|---|---|---|
| Asha Patil | 8.4 | CSE | Interview | Select, Reject |
| Rohan Mehta | 7.6 | IT | Shortlisted | Move to interview, Reject |
| Sneha Kulkarni | 9.1 | CSE | Selected | Final |

Only the allowed next steps are offered as buttons, following the hiring workflow.

### API responses

**Log in** — `POST /auth/login`
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5…",
  "user": {
    "id": "41b978e9-8e16-4911-b17c-c9391a56f79e",
    "email": "asha@demo.edu",
    "name": "Asha Patil",
    "role": "student",
    "createdAt": "2026-12-14T11:47:02.163Z"
  }
}
```

**Search drives** — `GET /drives?limit=1` (the password hash is never returned, and the list is paginated)
```json
{
  "items": [
    {
      "id": "c6e75c54-bea8-4c3d-8434-5280b0f72ab1",
      "companyId": "a6cb494d-2b70-462a-80d9-493d133b6e2c",
      "title": "Embedded Systems Engineer",
      "packageLpa": 9,
      "minCgpa": 7,
      "allowedBranches": ["ECE", "EEE"],
      "deadline": "2026-12-24T11:47:02.155Z",
      "createdBy": "187ce6d4-9a6f-4a32-a723-f9cca2121cb2",
      "createdAt": "2026-12-14T11:47:02.162Z",
      "companyName": "Umbrella Labs"
    }
  ],
  "total": 5,
  "page": 1,
  "limit": 1,
  "totalPages": 5
}
```

**Apply when not eligible** — `POST /drives/:id/apply` → `422`
```json
{
  "error": {
    "code": "RULE_VIOLATION",
    "message": "You are not eligible for this drive",
    "details": { "reasons": ["CGPA 8.4 is below the minimum of 8.5"] }
  }
}
```

**Drive statistics (coordinator)** — `GET /drives/:id/stats`
```json
{
  "stats": {
    "driveId": "aaab52a9-b0ac-45a2-abf6-77f7f32a0eab",
    "total": 3,
    "byStatus": { "applied": 0, "shortlisted": 1, "interviewed": 1, "selected": 1, "rejected": 0 },
    "selectionRate": 0.333
  }
}
```

**Illegal status change** — `PATCH /applications/:id/status` with `{ "status": "selected" }` on a shortlisted application → `422`
```json
{
  "error": {
    "code": "RULE_VIOLATION",
    "message": "Cannot change status from \"shortlisted\" to \"selected\"",
    "details": { "allowedNext": ["interviewed", "rejected"] }
  }
}
```

**Invalid input** — `POST /auth/register` with `{ "email": "x", "password": "1", "name": "" }` → `400`
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data",
    "details": [
      { "field": "email", "message": "Invalid email" },
      { "field": "password", "message": "password must be at least 8 characters" },
      { "field": "name", "message": "String must contain at least 1 character(s)" }
    ]
  }
}
```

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
- **Two repository implementations.** PostgreSQL for the real app, and an in-memory version used by the tests and by demo mode.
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
├── demoData.ts     # sample data for demo mode
├── demo.ts         # starts the app in demo mode
└── server.ts       # wires everything together
public/             # web interface: index.html, style.css, api.js (API client), app.js (pages)
sql/schema.sql      # database tables, constraints and indexes
tests/              # Jest tests
```

## Testing
46 automated tests with Jest and Supertest:
- the eligibility rules and status workflow
- every service, including filters, pagination and stats
- request validation and configuration
- the HTTP API end to end (login, roles, the full apply-to-selected flow, error responses)
- the demo-data seeding

## Tech stack
Node.js, TypeScript, Express, PostgreSQL, Zod, JWT, bcrypt, Docker and Docker Compose, Jest, Supertest, GitHub Actions; HTML, CSS and vanilla JavaScript for the web interface

## Getting started

**Quick look (no database needed)**
```bash
npm install
npm run dev:demo            # http://localhost:3000, with sample drives, students and applications
```
Demo mode keeps everything in memory, so data disappears when the server stops.
Log in as the coordinator (`coordinator@demo.edu`) or as a student (for example `asha@demo.edu`) with the password `demo12345`.

**Full setup with PostgreSQL**
```bash
npm install
cp .env.example .env        # then edit the values
docker compose up -d db     # starts PostgreSQL and creates the tables
npm run dev                 # API and web interface on http://localhost:3000
npm test
```
To run the API and the database together in Docker: `docker compose up --build`

## Ideas for next steps
- Redis caching for the drive list
- Rate limiting on login
- Email notifications when a status changes
- OpenAPI/Swagger documentation
