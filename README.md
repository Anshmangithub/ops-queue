# Ops Queue

A request management and automatic assignment application built using Next.js, TypeScript, and SQLite.

The application helps coordinators manage operational requests, assign them to agents based on their skills and available capacity, and track requests that cannot be assigned.

## Tech Stack

- Next.js (App Router)
- TypeScript
- SQLite
- Node.js
- Vitest

## Getting Started

### Requirements

- Node.js >= 22.13
- npm

### Installation

Clone the repository:

```bash
git clone <your-repository-url>
cd quickops-ops-queue
```

Install dependencies:

```bash
npm install
```

### Run the Application

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

### Run Tests

```bash
npm test
```

### Production Build

```bash
npm run build
npm start
```

## Features

- View all requests and their current status.
- Add new operational requests.
- Filter requests by priority and assignment status.
- Automatically assign requests to suitable agents.
- Check agent skills and available capacity before assigning.
- Display reasons for requests that cannot be assigned.
- Save requests and assignments in SQLite.
- Maintain existing assignments when running the assignment process again.

## Assignment Rules

The assignment system follows these rules:

1. Requests are processed by priority, creation date, and request ID.
2. Only unassigned requests are processed.
3. Agents must have the required skill.
4. Agents must have enough remaining capacity.
5. The agent with the most remaining capacity after assignment is selected.
6. If multiple agents have equal capacity, the agent with the lowest ID is selected.

If a request cannot be assigned, the application displays one of these reasons:

- `no_matching_skill` – No agent has the required skill.
- `no_capacity` – No eligible agent has enough available capacity.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/agents` | Get all agents and their capacity details. |
| GET | `/api/requests` | Get all requests and their assignment status. |
| POST | `/api/requests` | Create a new request. |
| POST | `/api/assign` | Run the automatic assignment process. |

## Database

The application uses SQLite for persistent storage.

- The database is automatically created on the first run.
- Initial agents and requests are loaded from `seed.json`.
- New requests and assignments are saved automatically.
- Data remains available after restarting the application.

The default database location is:

```text
data/quickops.db
```

To use a different database location, set the `QUEUE_DB` environment variable.

## Testing

Run the automated test suite using:

```bash
npm test
```

Tests cover:

- Skill matching.
- Insufficient agent capacity.
- Agent selection and tie-breaking.
- Request validation.
- Database persistence.
- Repeated assignment runs.

## Design Notes

**Data Model:** Agents, agent skills, and requests are stored separately. Remaining capacity is calculated from the effort points of assigned requests.

**Assignment Logic:** Requests are sorted by priority, creation date, and ID. Eligible agents are selected based on skills and remaining capacity.

**Idempotency:** Existing assignments are never changed when the assignment process runs again.

**Future Improvements:**
- Add API-level tests.
- Add assignment preview before execution.
- Add pagination for large request lists.

## Project Status

The core application functionality and automated tests are implemented.

- Application: Implemented
- Backend APIs: Implemented
- Database persistence: Implemented
- Assignment logic: Implemented
- Automated tests: Implemented
- Screenshot or recording: To be added
- Live deployment: Not included

## Time Spent

Approximately 2 hours.

