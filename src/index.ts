import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env.js";
import { migrate } from "./db/client.js";
import { minervaRoutes } from "./routes/minerva.js";
import { consultarRoutes } from "./routes/consultar.js";

await migrate();

const app = new Hono();

app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) return env.corsOrigins[0] ?? "*";
      return env.corsOrigins.includes(origin) ? origin : env.corsOrigins[0];
    },
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  })
);

app.get("/", (c) => c.json({ service: "minerva-api", version: "0.1.0" }));

app.route("/minerva", minervaRoutes);
app.route("/minerva", consultarRoutes);

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`minerva-api listening on http://localhost:${info.port}`);
});
