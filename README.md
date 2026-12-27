# Mingle

A mini social media app with user profiles, posts, comments, likes and follows.

## Features

- Sign up, log in and log out, with hashed passwords (scrypt)
- User profiles with a bio and post, follower and following counts
- Create and delete posts
- Comment on posts
- Like and unlike posts
- Follow and unfollow users
- **Home** feed with everyone’s posts, and a **Following** feed with posts from people you follow
- Responsive layout for desktop and mobile

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | SQLite (built-in `node:sqlite`) |

## Getting started

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm start
```

Open <http://localhost:3000>. The database file `mingle.db` is created on first run.

To try the follow system, create a second account in a private browser window.

## Project structure

```
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── server.js        # API and database
├── package.json
└── README.md
```

## Database tables

`users`, `sessions`, `posts`, `comments`, `likes`, `followers`

## API

All routes except register and login need an `Authorization: Bearer <token>` header.

| Method | Route | Description |
|---|---|---|
| POST | `/api/register` | Create an account |
| POST | `/api/login` | Log in |
| POST | `/api/logout` | Log out |
| GET, PUT | `/api/me` | View your profile or update your bio |
| GET | `/api/users` | List other users |
| GET | `/api/users/:id` | View a profile |
| POST | `/api/users/:id/follow` | Follow or unfollow |
| GET, POST | `/api/posts` | List or create posts |
| DELETE | `/api/posts/:id` | Delete your post |
| POST | `/api/posts/:id/like` | Like or unlike |
| POST | `/api/posts/:id/comments` | Add a comment |

## Limitations

This is a learning project. It has no login rate limiting or session expiry, so add both before using it publicly.
