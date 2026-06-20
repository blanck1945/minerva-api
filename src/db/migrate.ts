import { migrate } from "./client.js";

await migrate();
console.log("minerva-api: schema applied");
