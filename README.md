# Auth System

A modular, security-focused RESTful authentication and session management backend built with **Node.js**, **Express 5**, **MongoDB (Mongoose)**, and **Redis (ioredis)**.

---

## Implemented Features (Current State)

- **User Registration & Login**: Account creation and credential verification with trimmed/lowercased email normalization and `bcrypt` password hashing.
- **Dual-Token Authentication (JWT)**:
  - Short-lived **Access Tokens** (`15min`) passed via `Authorization: Bearer <token>` and validated by `verifyAccessToken` middleware.
  - Long-lived **Refresh Tokens** (`7d`) stored in `httpOnly`, `sameSite: "strict"` cookies (`secure` enabled in production).
  - Unique `jwtid` (`crypto.randomUUID()`) embedded in every access and refresh token to prevent identical-second token collisions.
- **Persistent Session Tracking & Atomic Refresh Token Rotation**:
  - Sessions are persisted in MongoDB (`session` collection) storing a **SHA-256 hash** of the refresh token alongside `userAgent`, `ipAddress`, and `revoke` state.
  - `GET /api/auth/refresh-token` atomically revokes the presented session and issues a rotated refresh token + new session record.
  - **Reuse Detection**: Presenting an already-revoked refresh token triggers automatic revocation of all active sessions for that user and clears the cookie.
- **Session Revocation on Logout & Password Change**:
  - `POST /api/auth/logout` revokes the current session and clears the refresh cookie.
  - `POST /api/auth/change-password` verifies the current password, updates `passwordHash` and `passwordChangedAt`, and revokes **all** active sessions for the user.
- **Redis-Backed Login Rate Limiting (Fail-Open)**:
  - IP-based rate limiter (`rate_limit:login:<ip>`) allowing up to **5 login attempts per 15-minute window** before returning HTTP `429` with remaining TTL.
  - Controlled via `REDIS_ENABLED=true` with `enableOfflineQueue: false` and exponential retry backoff; gracefully fails open when Redis is disabled or unavailable.
- **Password Reset Token Generation**:
  - `POST /api/auth/forget-password` generates a cryptographically random 32-byte token (`crypto.randomBytes(32)`) and stores its SHA-256 hash in MongoDB (`ResetToken`) with a 15-minute expiration (`validTill`). *(Email delivery is deferred for future implementation.)*

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime & Framework | Node.js (ES Modules), Express `^5.2.1` |
| Database & ODM | MongoDB, Mongoose `^9.7.4` |
| Cache / Rate Limiting | Redis, `ioredis ^5.11.1` |
| Authentication & Crypto | `jsonwebtoken ^9.0.3`, `bcrypt ^6.0.0`, Node `crypto` (SHA-256, `randomBytes`, `randomUUID`) |
| Middleware & Config | `cookie-parser ^1.4.7`, `dotenv ^17.4.2` |

---

## Project Structure

```text
Auth_System/
├── index.js                          # Express app entry point, middleware setup, /api/auth mount
├── .env.example                      # Environment variable template
├── package.json
└── src/
    ├── config/
    │   ├── dotenv.config.js          # Loads environment variables
    │   ├── mongo.config.js           # MongoDB connection helper (DB_CONNECT)
    │   └── redis.config.js           # ioredis client with backoff & availability logging
    ├── controller/
    │   └── auth.controller.js        # Auth handlers (register, login, logout, refresh, password ops)
    ├── middleware/
    │   ├── loginRateLimiter.js       # Redis IP rate limiter (5 req / 15 min)
    │   └── verifyToken.js            # Bearer JWT access token verification
    ├── model/
    │   ├── userModel.js              # User schema (credentials, role, status, lockout fields)
    │   ├── session.model.js          # Refresh token session schema (hashed token, UA, IP, revoke)
    │   └── resetToken.model.js       # Password reset token schema (hashed token, expiry, usedAt)
    ├── routes/
    │   └── auth.route.js             # /api/auth route definitions
    ├── services/                     # Reserved for future service layer (e.g., email/mailer)
    └── utils/
        ├── generateToken.js          # Access & refresh JWT generators with UUID jti
        ├── hashToken.js              # SHA-256 token hashing
        └── generateResetHash.js      # 32-byte reset token generator & SHA-256 hasher
```

---

## Getting Started

### Prerequisites
- **Node.js** (v18+ recommended for `crypto.randomUUID()` and ESM support)
- **MongoDB** instance (local or Atlas)
- **Redis** instance *(optional — required only when `REDIS_ENABLED=true`)*

### Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values:
   ```env
   PORT=3000
   MONGO_URL=mongodb://127.0.0.1:27017/auth_system
   BCRYPT_SALT=10
   JWT_ACCESS_SECRET=your_access_secret
   JWT_REFRESH_SECRET=your_refresh_secret
   NODE_ENV=development
   REDIS_ENABLED=false
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

---

## API Reference

Base path: `/api/auth`

| Method | Endpoint | Auth / Middleware | Request Body / Cookies | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/register` | Public | `{ firstName, lastName, email, password }` | Registers a new user, creates a session, sets `refreshToken` cookie, and returns `accessToken`. |
| `POST` | `/login` | `loginRateLimiter` | `{ email, password }` | Authenticates user, creates a session, sets `refreshToken` cookie, and returns `accessToken`. |
| `POST` | `/logout` | `verifyAccessToken` | `refreshToken` cookie | Revokes the current session in MongoDB and clears the `refreshToken` cookie. |
| `GET` | `/refresh-token` | Public | `refreshToken` cookie | Rotates the refresh token, revokes the old session (with reuse detection), and returns a new `accessToken`. |
| `POST` | `/change-password` | `verifyAccessToken` | `{ currentPassword, newPassword }` | Updates password, records `passwordChangedAt`, revokes all active user sessions, and clears cookie. |
| `POST` | `/forget-password` | Public | `{ email }` | Generates and stores a SHA-256 hashed 15-minute reset token (`// TODO`: email dispatch). |

---

## Data Models Overview

- **`user` (`userModel.js`)**: `firstName`, `lastName`, `email` (unique, lowercase), `passwordHash`, `role` (`"user" | "admin"`), `status` (`"active" | "suspended" | "disabled"`), `isVerified`, `passwordChangedAt`, `failedLoginAttempts`, `lockedUntil`.
- **`session` (`session.model.js`)**: `userID` (indexed ref to `user`), `refreshTokenHash`, `userAgent`, `ipAddress`, `revoke` (boolean).
- **`ResetToken` (`resetToken.model.js`)**: `resetTokenHash`, `email`, `createdAt`, `validTill`, `usedAt`.

---

## Possible Future Implementations

1. **Complete Password Reset & Email Delivery (`src/services/`)**:
   - Integrate an email service (e.g., Nodemailer / Resend / SMTP) inside `forgetPassword` to send reset links.
   - Add `POST /api/auth/reset-password` to verify the token hash, check `validTill` and `usedAt`, update the user's password, mark `usedAt`, and revoke all active sessions.
   - Return a generic `200` response on `forget-password` regardless of email existence to prevent user enumeration.
2. **Account Lockout & Status Enforcement**:
   - Wire up the existing `failedLoginAttempts`, `lockedUntil`, and `status` (`suspended` / `disabled`) fields in `userModel` during `login` and token verification.
3. **Email Verification Flow**:
   - Send a verification token on registration and enforce `isVerified` before allowing sensitive actions.
4. **Role-Based Access Control (RBAC)**:
   - Add authorization middleware (e.g., `requireRole("admin")`) leveraging the existing `user.role` field.
5. **Access Token Invalidation via `passwordChangedAt`**:
   - Reject access tokens whose `iat` precedes `user.passwordChangedAt` inside `verifyAccessToken`.
6. **Multi-Device Session Management**:
   - Add `GET /api/auth/sessions` and `DELETE /api/auth/sessions/:sessionId` so users can view active devices (via `userAgent` / `ipAddress`) and revoke individual sessions.
7. **Validation, Security Hardening & Tests**:
   - Add schema validation (`zod` or `joi`) for request payloads and password complexity rules.
   - Add `helmet`, CORS configuration, and automated unit/integration tests (e.g., Node test runner / Vitest + Supertest).
