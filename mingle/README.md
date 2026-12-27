# Mingle: mini social media app

**Stack:** HTML, CSS, JavaScript + Express.js + SQLite

## Run it
1. Install Node.js 22.13 or newer (24 LTS is fine).
2. In this folder run `npm install`, then `npm start`.
3. Open http://localhost:3000

The database (`mingle.db`) is created automatically. To try following and likes,
register a second account in a private window.

## Features
- Register, log in, log out (passwords are hashed with scrypt)
- User profiles with bio and post, follower and following counts
- Create and delete posts; add comments
- Like/unlike and follow/unfollow
- Home feed and Following feed

## Database tables
users, sessions, posts, comments, likes, followers

## Structure
    server.js       API and database
    public/         index.html, style.css, app.js
