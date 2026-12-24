// Services that have their own page: everything in services.json except those marked "coming soon"
import { readFileSync } from "node:fs";
export default () => JSON.parse(readFileSync(new URL("./services.json", import.meta.url), "utf8")).items.filter((s) => !s.comingSoon);
