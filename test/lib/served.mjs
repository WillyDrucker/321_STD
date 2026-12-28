// served.mjs - a scratch project with a dev server that says how often it was asked, for the tests of `server`.

import { spawn } from "node:child_process";
import { createServer } from "node:http";

import { project } from "./project.mjs";

// A port nobody has right now.
export const freePort = () => new Promise((done) => { const s = createServer().listen(0, "localhost", () => { const { port } = s.address(); s.close(() => done(port)); }); });
export const get = async (port, path = "") => { try { return await (await fetch(`http://localhost:${port}/${path}`)).text(); } catch { return null; } };

// Goes down on /crash and closes only that port on /close. `status` asking for a sign of life doesn't count.
const web = (ports) => `import { createServer } from "node:http";
let n = 0;
for (const port of ${JSON.stringify(ports)}) createServer(function (q, r) {
  if (q.method === "HEAD") { r.end(); return; }
  if (q.url === "/crash") process.exit(7);
  if (q.url === "/close") { this.close(); this.closeAllConnections(); return; }
  n += 1;
  console.log("\\u001b[32masked\\u001b[39m");
  r.end(String(n));
}).listen(port, "localhost");
`;

// `behind` gives it a second port, and `with` the home folder of another one, so they're on the same PC.
export async function served(t, name, { behind = false, with: neighbor = null } = {}) {
  // Named before the project's own cleanup, since Windows can't delete a folder a server runs in.
  t.after(() => p.engine("server", "stop"));
  const [port, secondPort] = [await freePort(), behind ? await freePort() : undefined];
  const p = await project(name);
  if (neighbor) Object.assign(p.env, { HOME: neighbor.env.HOME, USERPROFILE: neighbor.env.USERPROFILE });
  p.write("web.mjs", web([port, secondPort].filter(Boolean)));
  p.registry((index) => { index.server = { run: "node web.mjs", port, secondPort }; });
  // Runs the keeper itself, which a plain start leaves behind, and gives its exit code once it has ended.
  const start = () => {
    const keeper = spawn(process.execPath, [p.at("AIDOCS/tools/engine.mjs"), "server", "start"], { cwd: p.root, env: { ...process.env, ...p.env, CLAUDECODE: "", SERVER_KEEPER_ASIDE: "1" }, stdio: "ignore" });
    return { ended: new Promise((done) => keeper.on("close", done)) };
  };
  const order = async (word) => (await p.engine("server", word)).out;
  // How things are, once the server got there. A failed `fetch` wouldn't show that it's gone, since Node 22 gives a
  // connection up when this process was busy for a moment.
  const once = (state) => async () => {
    for (let i = 0; i < 50; i += 1) {
      const said = await order("status");
      if (said.startsWith(`${name}: ${state}`)) return said;
      await new Promise((next) => setTimeout(next, 100));
    }
    return `it never said "${state}"`;
  };
  return { p, port, secondPort, start, order, up: once("running at"), down: once("not running") };
}
