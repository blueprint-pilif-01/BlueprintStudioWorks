# Blueprint Studio Works

Blueprint Studio Works is a full-stack studio website and client management platform. It combines a public portfolio and service catalogue with secure client and administrator workspaces for managing projects, packages, contracts, feedback, and delivery progress.

## Problem it solves

Small web studios often separate marketing, lead capture, project tracking, contracts, and client communication across unrelated tools. This project brings those workflows into one branded platform so prospects can understand the studio's work and existing clients can follow delivery from a single account.

## Core capabilities

### Public website

- Studio overview, service packages, pricing, and contact flow
- Portfolio with dedicated case-study pages
- Responsive navigation, page transitions, reduced-motion support, and cookie consent
- Route-level code splitting for faster initial loading
- English and Romanian interface support

### Client portal

- Secure account access and invitation acceptance
- Project overview and live delivery progress
- Website and package information
- Contract review and digital signing
- Support and feedback workflows

### Administration

- Client and account management
- Package and project-site management
- Contract templates, contract generation, and status tracking
- Feedback review and activity history
- Role-based access for client and administrator areas

### Backend services

- REST API built with Express
- PostgreSQL persistence
- JWT authentication and password hashing
- SMTP email notifications
- PDF contract generation and signature handling
- Request rate limiting, CORS configuration, and file uploads

## Technology

### Frontend

- React 19
- TypeScript
- Vite 7
- React Router 7
- Tailwind CSS
- Framer Motion
- Radix UI primitives

### Backend

- Node.js and Express
- PostgreSQL
- JSON Web Tokens and bcrypt
- Nodemailer
- PDF-Lib

## Repository structure

```text
BlueprintStudioWorks/
|-- backend/               Express API, database scripts, and email services
|-- config/                Project-site configuration
|-- public/                Static assets and synchronized client sites
|-- scripts/               Build and content synchronization utilities
|-- src/
|   |-- components/        Shared UI, layout, authentication, and dashboard components
|   |-- contexts/          Authentication, language, theme, and transition state
|   |-- hooks/             API, animation, accessibility, and performance hooks
|   |-- lib/               API client and project-site utilities
|   `-- pages/             Public pages, case studies, client portal, and administration
`-- package.json           Frontend scripts and dependencies
```

## Local development

### Frontend

```bash
npm install
npm run dev
```

The development server runs at `http://localhost:5173` by default.

### Backend

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env`, provide the local database, JWT, CORS, and SMTP values, then initialize the database:

```bash
npm run db:migrate
npm run db:seed-admin
npm run db:seed-packages
npm run dev
```

The API runs at `http://localhost:3001` by default.

## Quality checks

```bash
npm run type-check
npm run lint
npm run build
```

The production build is written to `dist/`.

## Configuration

The frontend API location is configured through the Vite environment files. Backend configuration is documented in `backend/.env.example`; do not commit production credentials or secrets.

## License

This is proprietary software developed for Blueprint Studio Works. No licence is granted for reuse, redistribution, or commercial deployment.

