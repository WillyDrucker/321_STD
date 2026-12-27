// ports.mjs - the list of ports on this PC, so no two projects take the same one. Each project's folder has a line
// with its port and a second one, for what runs behind its site. A folder that ends in /* says where the projects
// below it start to count.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { isBelow, isFile, isSamePlace, PC_FOLDER, readJSON, REGISTRY, ROOT } from "./paths.mjs";

export const PORT_LIST = join(PC_FOLDER, "ports.json");
const BELOW = "/*";
const ANYWHERE = { port: 3211, secondPort: 4321 };

const both = ({ port, secondPort }) => [port, secondPort].filter(Boolean);
const pair = (ports) => both(ports).join(" and ");

// A project whose folder is gone holds no port, and its line goes at the next write. A damaged list counts as an
// empty one, with what's wrong in `fault`, so a server starts all the same and nothing writes over it.
function readList() {
  try {
    const lines = isFile(PORT_LIST) ? Object.entries(readJSON(PORT_LIST)).map(([folder, ports]) => ({ folder, ...ports })) : [];
    return { projects: lines.filter(({ folder }) => !folder.endsWith(BELOW) && existsSync(folder)), starts: lines.filter(({ folder }) => folder.endsWith(BELOW)), fault: null };
  } catch { return { projects: [], starts: [], fault: `${PORT_LIST} is damaged, so nothing looks after the ports until somebody puts it right` }; }
}

function writeList(lines) {
  const text = lines.map(({ folder, ...ports }) => `  ${JSON.stringify(folder)}: ${JSON.stringify(ports)}`).join(",\n");
  mkdirSync(PC_FOLDER, { recursive: true });
  writeFileSync(PORT_LIST, `{\n${text}\n}\n`, "utf8");
}

const isMine = ({ folder }) => isSamePlace(folder, ROOT);

// Where the projects in the closest folder above this one start to count.
const startHere = (starts) => starts
  .filter(({ folder }) => isBelow(folder.slice(0, -BELOW.length), ROOT))
  .sort((one, other) => other.folder.length - one.folder.length)[0] ?? ANYWHERE;

// The ports the list has for this project, or the next two nobody has.
export function portsHere({ projects, starts } = readList()) {
  const { port, secondPort } = startHere(starts);
  const taken = new Set(projects.flatMap(both));
  let n = 0;
  while (taken.has(port + n) || taken.has(secondPort + n)) n += 1;
  return projects.find(isMine) ?? { port: port + n, secondPort: secondPort + n };
}

// What the list has against the ports in a project's registry, or null. With `adds`, a project it doesn't know
// gets its line, and the second port that goes with its first.
export function checkPorts({ port, secondPort }, adds) {
  const list = readList();
  const { projects, starts, fault } = list;
  if (fault) return fault;
  const mine = projects.find(isMine);
  if (mine) return mine.port === port && (!secondPort || mine.secondPort === secondPort) ? null : `This PC's list of ports has ${pair(mine)} for this project, and ${REGISTRY} has ${pair({ port, secondPort })}. Stop the server, change the number there and wherever else it stands, and start it again. If it's the list that's wrong, that's ${PORT_LIST}`;
  const wanted = both({ port, secondPort });
  if (projects.some((one) => both(one).some((other) => wanted.includes(other)))) return `This PC's list of ports has ${pair({ port, secondPort })} for another project. The next two nobody has are ${pair(portsHere(list))}`;
  if (!adds) return null;
  const start = startHere(starts);
  const goesWith = port >= start.port && port < start.secondPort ? start.secondPort + port - start.port : undefined;
  try { writeList([...projects, { folder: ROOT.replaceAll("\\", "/"), port, secondPort: secondPort ?? goesWith }, ...starts]); } catch (e) { return `This project got no line in ${PORT_LIST}: ${e.message}`; }
  return null;
}

// Every project on the list. `setUp` is the port in its own registry, which can still be another one. A registry
// that can't be read, as in the middle of a merge, doesn't say whether the project is a local one, so it counts as that.
export function listedProjects() {
  const { projects, starts, fault } = readList();
  const registry = (folder) => { try { return isFile(join(folder, REGISTRY)) ? readJSON(join(folder, REGISTRY)) : {}; } catch { return { privacy: "local" }; } };
  return {
    fault,
    starts: starts.map(({ folder, ...ports }) => ({ folder: folder.slice(0, -BELOW.length), ports: pair(ports) })),
    projects: projects.map(({ folder, port, secondPort }) => {
      const { project_name: name = basename(folder), privacy, server } = registry(folder);
      return { name, port, secondPort, local: privacy === "local", setUp: server?.port ?? null };
    }).sort((one, other) => one.port - other.port),
  };
}
