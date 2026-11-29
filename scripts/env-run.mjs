#!/usr/bin/env node
/*
 * Run or build the frontend for production or staging.
 *
 *   npm run pick                        asks: environment, then action
 *   npm run pick -- staging build       no questions
 *   npm run pick -- production dev      asks you to type "production" first
 *
 * Shortcuts: npm run dev:staging, npm run build:staging, npm run preview:staging
 *
 * Staging uses `vite --mode staging`, which reads .env.staging.local (git-ignored)
 * and shows a STAGING badge. The API URL is baked in at build time, so a staging
 * build and a production build are different outputs. Production keeps today's
 * scripts unchanged.
 *
 * No dependencies on purpose.
 */
import { spawn } from "node:child_process";
import readline from "node:readline";

const ACTIONS = {
  dev: { about: "dev server", script: { staging: "dev:staging", production: "dev" } },
  build: { about: "production-ready bundle in dist/", script: { staging: "build:staging", production: "build" } },
  preview: { about: "serve the last build", script: { staging: "preview:staging", production: "preview" } },
};
const ENVS = ["staging", "production"];

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const ask = (rl, question) => new Promise((resolve) => rl.question(question, (a) => resolve(a.trim())));

const [envArg, actionArg] = process.argv.slice(2);
const rl = process.stdin.isTTY ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
const needTerminal = () =>
  fail(`No terminal to ask in. Use: npm run pick -- <${ENVS.join("|")}> <${Object.keys(ACTIONS).join("|")}>`);

let env = envArg;
if (!env) {
  if (!rl) needTerminal();
  const a = await ask(rl, "Environment?  [1] staging   [2] production : ");
  env = a === "1" || /^s/i.test(a) ? "staging" : a === "2" || /^p/i.test(a) ? "production" : a;
}
if (!ENVS.includes(env)) fail(`Unknown environment "${env}". Use staging or production.`);

let action = actionArg;
if (!action) {
  if (!rl) needTerminal();
  const names = Object.keys(ACTIONS);
  const menu = names.map((n, i) => `  [${i + 1}] ${n.padEnd(8)} ${ACTIONS[n].about}`).join("\n");
  const a = await ask(rl, `Action?\n${menu}\n: `);
  action = names[Number(a) - 1] || a;
}
if (!ACTIONS[action]) fail(`Unknown action "${action}". Use ${Object.keys(ACTIONS).join(", ")}.`);

if (env === "production" && action === "dev") {
  if (!rl) fail("Refusing to start a production dev server without a terminal to confirm.");
  const c = await ask(rl, 'This talks to the PRODUCTION API. Type "production" to continue: ');
  if (c !== "production") fail("Cancelled.");
}
if (rl) rl.close();

const script = ACTIONS[action].script[env];
console.log(`\n> npm run ${script}   (${env})\n`);
const child = spawn(`npm run ${script}`, { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code === null ? 1 : code));
