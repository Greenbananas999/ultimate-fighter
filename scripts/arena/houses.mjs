// Saves the game's own houses for the painted views round the four towns, so the painted ones match the real ones.
// node houses.mjs <work folder>   (run it inside the repository; writes houses/<town>.json and .bin)
import fs from "fs";
import { createServer } from "vite";

const out = `${process.argv[2]}/houses`;
fs.mkdirSync(out, { recursive: true });
const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { buildHouse } = await vite.ssrLoadModule("/src/render/town/house.ts");
const { buildFence } = await vite.ssrLoadModule("/src/render/town/things.ts");
const { Piles } = await vite.ssrLoadModule("/src/render/town/pile.ts");
const { layTown } = await vite.ssrLoadModule("/src/sim/town/lay.ts");
for (const id of ["medieval", "hamlet", "ww2", "iraq"]) {
  const list = [], numbers = [];
  let at = 0;
  const add = (name, build) => {
    const piles = new Piles(() => 1);
    build(piles);
    for (const [pic, g] of piles.shapes()) {
      const n = g.index.count, { position, uv, color } = g.attributes;
      const part = new Float32Array(n * 8);
      for (let i = 0; i < n; i++) {
        const k = g.index.array[i];
        part.set([position.getX(k), -position.getZ(k), position.getY(k), uv.getX(k), uv.getY(k), color.getX(k), color.getY(k), color.getZ(k)], i * 8);
      }
      numbers.push(Buffer.from(part.buffer));
      list.push({ name, pic, at, corners: n });
      at += n;
    }
  };
  // One side of two layouts: about ten houses, each with its front looking to -Y.
  const houses = [1, 4].flatMap((k) => layTown(id, k).houses.filter((h) => h.z < 0));
  houses.forEach((h, i) => add(`house${i}`, (piles) => buildHouse(piles, id, { ...h, x: 0, z: 0, turn: 0 })));
  add("fence", (piles) => buildFence(piles, id, { a: { x: -4, z: 0 }, b: { x: 4, z: 0 }, tall: id === "iraq" }, 3));
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ parts: list, sizes: houses.map((h) => [h.wide, h.deep]) }));
  fs.writeFileSync(`${out}/${id}.bin`, Buffer.concat(numbers));
  console.log(id, houses.length, "houses", at / 3, "triangles");
}
await vite.close();
