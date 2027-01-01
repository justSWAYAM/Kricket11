import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { accounts } from "./accounts.js";
import type { gameCache } from "./games.js";
import { deliver, draw, summary, targets, type Match } from "./chase-engine.js";

const input = z.union([
  z.object({ level: z.enum(Object.keys(targets) as (keyof typeof targets)[]) }).strict(),
  z.object({ id: z.uuid(), ball: z.int().positive(), player: z.string().min(1).max(100).nullable() }).strict(),
]);
type State = Match & { version: string };

export function chaseRoutes(
  api: FastifyInstance,
  db: PrismaClient,
  identity: ReturnType<typeof accounts>,
  games: ReturnType<typeof gameCache>,
) {
  const starts=api.createRateLimit({max:15,timeWindow:"1 minute"});
  api.post("/chase", { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (req, reply) => {
    const parsed = input.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Invalid match or player" });
    const body = parsed.data;
    if ("level" in body) {
      const limit=await starts(req);
      if(!limit.isAllowed&&limit.isExceeded)
        return reply.code(429).header("Retry-After",limit.ttlInSeconds).send({error:"Too many starts. Try again shortly."});
    }
    const [{ chase: loadChase, pack }, user] = await Promise.all([games(), identity(req)]);
    const owner = user?.id ?? null;
    if (pack.disabled.includes("Chase Master")) return reply.code(409).send({ error: "Game paused" });
    const chase = await loadChase();
    if ("level" in body) {
      const target = targets[body.level],
        id = randomUUID();
      const state: State = { deck: draw(chase.pool, target), history: [], target, version: chase.version };
      await db.chaseMatch.deleteMany({ where: { expires: { lt: new Date() } } });
      await db.chaseMatch.create({ data: { id, owner, state, expires: new Date(Date.now() + 86400000) } });
      return { id, ...summary(state), extra: chase.extra };
    }
    const { id, ball, player } = body;
    // Lock before reading the ordinal. A lost response can be replayed after
    // a reconnect or API restart without ever scoring a second delivery.
    const result = await db.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ state: State; owner: string | null }[]>`
        SELECT state,owner FROM app."ChaseMatch" WHERE id=${id} AND expires>now() FOR UPDATE`;
      if (!row || row.owner !== owner) return { error: "Match expired or profile changed. Restart to play." };
      const { state } = row;
      const old = state.history[ball - 1];
      if (old?.player === player)
        return { id, ...summary({ ...state, history: state.history.slice(0, ball) }) };
      if (old || ball !== state.history.length + 1 || !summary(state).question)
        return { error: "This delivery is no longer active." };
      if (chase.version !== state.version) return { error: "Cricket data changed. Restart for the new edition." };
      const q = state.deck[ball-1];
      const board = chase.boards.get(q.context);
      if (!board || (player !== null && (!chase.names.has(player) ||
        (q.format === "IPL" && !chase.boards.get("IPL matches")!.has(player)))))
        return { error: "Statistic unavailable. Select another player." };
      const next = deliver(state, ball, player, board, chase.names);
      await tx.chaseMatch.update({ where: { id }, data: { state } });
      return { id, ...next };
    });
    if ("error" in result) reply.code(409);
    return result;
  });
}
