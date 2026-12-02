# Welcome screen and local database setup

## Post-login welcome screen
After a successful sign-in, the app displays `Welcome [First Name]!` on a separate screen.
After 3 seconds, it automatically continues to the main app. A saved session restored when
the app launches does not show the welcome screen again.

## Local MySQL setup
Copy `server/env.example` to `server/.env`, then set the MySQL username and password
for your local MySQL installation. The example uses `root`; change it if you use another
MySQL account. Do not commit or share `server/.env`.

## Mobile API URL
Copy `.env.example` to `.env`. For a physical phone, replace `localhost` in
`EXPO_PUBLIC_API_URL` with your Mac's current Wi-Fi IP address. Keep the backend
running while testing the app. Do not commit or share `.env`.
