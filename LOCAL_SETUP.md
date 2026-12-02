# Run CareSago locally (without Docker)

This guide is for a first-time developer who wants to start and check CareSago on their own computer. Docker is **not required**. You will need to install Node.js and MySQL yourself.

## 1. Install the required software

- **Node.js 20 or newer** (includes npm): https://nodejs.org/
- **MySQL Server 8**: https://dev.mysql.com/downloads/mysql/

Start the MySQL service after installing it. You can use MySQL Workbench or another MySQL client to manage the database.

> Redis is optional for one local backend process. The backend has an in-memory fallback when Redis is unavailable. Some caching or real-time behavior will not be shared across multiple backend processes.

## 2. Download the project

Open a terminal (PowerShell on Windows, Terminal on macOS/Linux) and run:

```bash
git clone https://github.com/TRANSZIO/Caresago.git
cd Caresago
```

If you do not have Git, download the repository ZIP from GitHub and open a terminal in the extracted `Caresago` folder.

## 3. Create the local MySQL database

Connect to your local MySQL server using MySQL Workbench or a terminal, then run:

```sql
CREATE DATABASE caresago_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Use a MySQL account that can access this database. The example below uses the `root` account; replace `YOUR_MYSQL_PASSWORD` with the password you set during MySQL installation. If the password contains special characters, URL-encode them in the connection URL.

## 4. Set up and start the backend

Open a terminal in the project folder and run:

```bash
cd backend
```

Create `backend/.env` by copying `backend/.env.example`:

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

**macOS/Linux**

```bash
cp .env.example .env
```

Edit `backend/.env` and set `DATABASE_URL` to your own MySQL password, for example:

```dotenv
DATABASE_URL="mysql://root:YOUR_MYSQL_PASSWORD@localhost:3306/caresago_db"
```

Install packages, generate the Prisma client, and start the development server:

```bash
npm install
npx prisma generate
npm run dev
```

Keep this terminal open. On the first startup, the backend creates the tables and initial admin data. You should see a message that the API is running at `http://localhost:5000`.

## 5. Set up and start the frontend

Open a **second terminal** in the project folder, then run:

```bash
cd frontend
```

Create `frontend/.env.local` from the example:

**Windows PowerShell**

```powershell
Copy-Item .env.example .env.local
```

**macOS/Linux**

```bash
cp .env.example .env.local
```

Install packages and start the frontend:

```bash
npm install
npm run dev
```

Keep this terminal open too.

## 6. Open the app and check it

- Open **http://localhost:3000** to use the app.
- Open **http://localhost:5000/api-docs** to view the backend API documentation.
- The backend's default local admin credentials are username `developer` and password `Admin@12345`, unless you set different super-admin values in `backend/.env`.

These credentials are for local testing only. Change them before using a shared or production environment.

## Stop the app

Press `Ctrl+C` in each terminal running the backend and frontend. MySQL can be stopped through your operating system's Services app or MySQL tools.

## Common problems

- **Backend cannot connect to MySQL:** Confirm the MySQL service is running, the database exists, and the username/password in `backend/.env` are correct.
- **Frontend cannot reach the API:** Make sure the backend is still running on port `5000` and `frontend/.env.local` contains the example localhost API and WebSocket URLs.
- **Port already in use:** Stop the other program using port `3000` or `5000`, then restart CareSago.
- **Redis warning:** It is okay for a single local test run; the backend should use its in-memory fallback.
