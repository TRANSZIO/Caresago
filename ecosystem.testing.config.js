module.exports = {
  apps: [
    {
      name: "caresago-backend",
      script: "dist/server.js",
      cwd: "./backend",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 5001
      }
    },
    {
      name: "caresago-frontend",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3001",
      cwd: "./frontend",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production"
      }
    }
  ]
};
