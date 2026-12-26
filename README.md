# Tarik (ታሪክ) — Share Ethiopia's History & Stories

A complete, production-style Ethiopian heritage & history social media platform built with **HTML, CSS, vanilla JavaScript** on the frontend and **Node.js, Express.js, and SQLite** on the backend. Every feature works end-to-end with real persistence, JWT authentication, ownership checks, image uploads, and responsive UI states.

## Features

- **Authentication & Security**
  - Register, sign in, and fetch the active session (`GET /api/auth/me`) using `bcryptjs` password hashing and JWT Bearer tokens.
  - Protected write routes require authentication; editing or deleting posts/comments enforces strict ownership (`403 Forbidden` for non-owners).
  - Safe XSS escaping on all user-generated content and strict URL validation.
- **Posts & Media Uploads**
  - Create text posts with optional real image file uploads (`multer` saved locally to `uploads/` with MIME/extension & 5 MB size validation) or validated external image URLs.
  - Edit and delete your own posts (automatically removes replaced/deleted local upload files).
- **Explore & Following Feeds (`index.html`)**
  - Switch between **Explore** (all posts) and **Following** (posts from followed accounts).
  - Live pagination (`Load more posts`), relative timestamps (`45m ago`), loading skeletons, and empty states.
- **Likes & Comments**
  - Like/unlike posts with instant counter updates and duplicate prevention (`PRIMARY KEY (user_id, post_id)`).
  - View, add, and delete your own comments inline beneath any post without reloading the page.
- **Follow System & User Profiles (`profile.html`)**
  - Follow/unfollow users from post cards, the **Who to follow** sidebar, search results, or profile pages with live follower/following counts.
  - View any user's profile (avatar, bio, join date, posts count, followers/following dialogs, and posts list).
  - Edit your own full name, bio, and avatar (file upload, URL, or removal).
- **Live Search**
  - Debounced search across users (by username or full name) and posts (by content or author).
- **Responsive Design & UX**
  - Mobile-first 3-column layout collapsing cleanly to a single-column feed with sticky bottom navigation.
  - Native accessible `<dialog>` modals, inline form validation (`:user-invalid`), and non-intrusive toast notifications.

## Tech Stack

- **Frontend:** HTML5, CSS3 (CSS Variables, Grid/Flexbox), Vanilla JavaScript
- **Backend:** Node.js, Express.js, `bcryptjs`, `jsonwebtoken`, `multer`, `cors`, `dotenv`
- **Database:** SQLite via `better-sqlite3` with **WAL mode** and **Foreign Keys** enabled

## Project Structure

```text
CodeAlpha_SocialMedia/
├── backend/
│   ├── config.js              # Environment config & paths
│   ├── db.js                  # SQLite schema, WAL/FK setup, auto-seeding
│   ├── server.js              # Express app & static file serving
│   ├── middleware/
│   │   ├── auth.js            # JWT requireAuth / optionalAuth middleware
│   │   └── upload.js          # Multer image validation & cleanup helpers
│   ├── routes/
│   │   ├── auth.js            # /api/auth/*
│   │   ├── posts.js           # /api/posts/*
│   │   ├── comments.js        # /api/posts/:id/comments & /api/comments/:id
│   │   ├── users.js           # /api/users/*
│   │   └── search.js          # /api/search
│   └── utils/
│       └── validation.js      # Input validation & JSON formatters
├── public/
│   ├── index.html             # Explore & Following feed
│   ├── profile.html           # User profile & edit profile dialog
│   ├── css/styles.css         # Responsive design system
│   └── js/
│       ├── api.js             # Fetch API wrapper with JWT handling
│       ├── ui.js              # Shared modals, toasts, cards, search, escaping
│       ├── feed.js            # Feed, composer, pagination logic
│       └── profile.js         # Profile page & edit profile logic
├── uploads/
│   └── .gitkeep               # Uploaded media stored here (gitignored)
├── .env.example               # Sample environment variables
├── .gitignore
├── package.json
└── README.md
```

## Database Schema

- `users`: `id`, `username`, `email`, `password_hash`, `full_name`, `bio`, `avatar_url`, `created_at`
- `posts`: `id`, `user_id`, `content`, `image_url`, `created_at`, `updated_at`
- `comments`: `id`, `post_id`, `user_id`, `content`, `created_at`
- `likes`: `user_id`, `post_id`, `created_at` (composite PK)
- `follows`: `follower_id`, `following_id`, `created_at` (composite PK, `CHECK (follower_id != following_id)`)

On first run against an empty database, the app automatically seeds **3 demo users** and **6 sample heritage posts** with working photography, comments, likes, and follows.

### Demo Accounts

All seeded demo accounts use the password **`Password123!`**:

| Name | Username | Email |
| --- | --- | --- |
| Selam Bekele | `selam.bekele` | `selam@tarik.et` |
| Dawit Tadesse | `dawit.tadesse` | `dawit@tarik.et` |
| Meron Alemu | `meron.alemu` | `meron@tarik.et` |

## Setup & Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment (optional):**
   Copy `.env.example` to `.env` and set a strong `JWT_SECRET`:
   ```bash
   cp .env.example .env
   ```

3. **Start the server:**
   ```bash
   npm start
   ```
   (For auto-reload during development, run `npm run dev`.)

4. **Open in browser:**
   Visit [http://localhost:3000](http://localhost:3000).

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health check |
| `POST` | `/api/auth/register` | Public | Register a new account |
| `POST` | `/api/auth/login` | Public | Sign in and receive JWT |
| `GET` | `/api/auth/me` | Required | Get current authenticated user |
| `GET` | `/api/posts` | Optional* | List posts (`?feed=explore\|following&limit=10&offset=0&username=...`) |
| `GET` | `/api/posts/:id` | Optional | Get a single post |
| `POST` | `/api/posts` | Required | Create post (JSON or `multipart/form-data` with `image`) |
| `PUT` / `PATCH` | `/api/posts/:id` | Owner | Edit own post |
| `DELETE` | `/api/posts/:id` | Owner | Delete own post |
| `POST` | `/api/posts/:id/like` | Required | Like a post |
| `DELETE` | `/api/posts/:id/like` | Required | Unlike a post |
| `GET` | `/api/posts/:id/comments` | Public | List comments for a post |
| `POST` | `/api/posts/:id/comments` | Required | Add a comment |
| `DELETE` | `/api/comments/:id` | Owner | Delete own comment |
| `GET` | `/api/users/suggested` | Optional | Suggested users to follow |
| `GET` | `/api/users/:identifier` | Optional | View user profile by username or ID |
| `GET` | `/api/users/:identifier/followers` | Optional | List followers |
| `GET` | `/api/users/:identifier/following` | Optional | List following |
| `PUT` / `PATCH` | `/api/users/me` | Required | Update own name, bio, or avatar |
| `POST` | `/api/users/:id/follow` | Required | Follow a user |
| `DELETE` | `/api/users/:id/follow` | Required | Unfollow a user |
| `GET` | `/api/search?q=...` | Optional | Search users and posts |

\* `feed=following` requires authentication.
