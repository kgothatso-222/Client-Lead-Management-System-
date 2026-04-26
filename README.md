# Simple CRM

A simple CRM application built with Node.js, Express, and vanilla JavaScript.

## Features
- Add new leads with name, email, source, and status
- Update lead status
- Add follow-up notes to each lead
- Delete leads
- Data stored in MySQL

## Setup
1. Install MySQL locally or use a hosted MySQL instance.
2. Copy `.env.example` to `.env`.
3. Update `.env` with your database credentials.

## Run locally
1. Open a terminal in `CRM`
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:4000`

The app will create the database and `leads` table automatically if they do not exist.
