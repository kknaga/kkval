/* eslint-disable @typescript-eslint/no-require-imports */
require("dotenv").config();

const port = process.env.PORT || "3002";

module.exports = {
  apps: [
    {
      name: "kkval-web",
      script: "node_modules/.bin/next",
      args: `start -p ${port}`,
      node_args: "--max-old-space-size=384",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      kill_timeout: 5000,
      max_memory_restart: "768M",
      env: {
        NODE_ENV: "production",
        PORT: port,
        MALLOC_ARENA_MAX: "2",
      },
    },
    {
      name: "kkval-worker",
      script: "/usr/bin/node",
      args: "--max-old-space-size=1024 --import tsx src/worker/index.ts",
      node_args: "--max-old-space-size=1024",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      kill_timeout: 8000,
      max_memory_restart: "1536M",
      env: {
        NODE_ENV: "production",
        MALLOC_ARENA_MAX: "2",
      },
    },
  ],
};
