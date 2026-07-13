/**
 * PM2 config for the metro2020 Windows VM.
 * Runs the production Next.js server directly through node (the reliable way
 * to run npm-based apps under PM2 on Windows — no shell wrapper).
 *
 * Usage:  npm run build   (once, after every code update)
 *         pm2 start ecosystem.config.js
 *         pm2 save
 */
module.exports = {
  apps: [
    {
      name: "time-off-tracker",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3100",
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      windowsHide: true,
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
