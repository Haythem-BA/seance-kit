// The `--import` entry of a simulation child. It runs on the child's main thread,
// reads SEANCE_OVERRIDES, and registers the override hook with the parsed object
// as `data`. The hook gets its data directly, so it does not depend on env
// inheritance by the hooks thread.

import { register } from "node:module";

const data: unknown = JSON.parse(process.env.SEANCE_OVERRIDES ?? "{}");
register(new URL("./override-hook.ts", import.meta.url), { data });
