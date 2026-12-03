import { describe, expect, it } from "vitest";
import { startingBotMarkLook, withBotMarkShape } from "../bots/bot-look.js";
import { botMarkInkFor, botMarkShapeFor, botMarkStateForActivity } from "./bot-mark.js";
import { botMarkLookFor, groupAvatarPlaces } from "./bot-mark-look.js";

describe("botMarkLookFor", () => {
  it("keeps a data photo a photo and never treats another URL as one", () => {
    expect(botMarkLookFor({ color: "data:image/png;base64,AAAA" })).toEqual({
      kind: "image",
      imageUrl: "data:image/png;base64,AAAA",
    });
    expect(botMarkLookFor({ color: "https://example.test/a.png", identity: "b" }).kind).toBe(
      "mark",
    );
  });

  it("draws the picked body and ink over the colour's", () => {
    expect(
      botMarkLookFor({ color: "#2A92FE", identity: "bot-1", lookShape: "heart", lookColor: "red" }),
    ).toMatchObject({ kind: "mark", shape: "heart", ink: "red", identity: "bot-1" });
  });

  it("falls back to the Avatar Studio shape, then the identity's body, and the colour's ink", () => {
    expect(botMarkLookFor({ color: "#2A92FE::shape_3", identity: "bot-1" })).toMatchObject({
      shape: botMarkShapeFor("bot-1", null, 3),
    });
    expect(botMarkLookFor({ color: "#2A92FE", identity: "bot-1" })).toMatchObject({
      shape: botMarkShapeFor("bot-1"),
      ink: botMarkInkFor(null, "#2A92FE", "bot-1"),
    });
  });

  it("grays a sleeping bot and fixes the waking look", () => {
    expect(botMarkLookFor({ color: "#2A92FE", status: "asleep" })).toMatchObject({
      ink: "gray",
      fixed: "asleep",
    });
    expect(botMarkLookFor({ color: "#2A92FE", status: "waking" })).toMatchObject({
      fixed: "waking",
    });
    expect(botMarkLookFor({ color: "#2A92FE", status: "running" })).toMatchObject({
      fixed: undefined,
    });
  });
});

describe("botMarkStateForActivity", () => {
  it("shows work, thinking, waiting and a just-finished run", () => {
    expect(botMarkStateForActivity("writing")).toBe("working");
    expect(botMarkStateForActivity("thinking")).toBe("thinking");
    expect(botMarkStateForActivity("waiting")).toBe("blocked");
    expect(botMarkStateForActivity("idle", "completed")).toBe("done");
    expect(botMarkStateForActivity("idle")).toBe("idle");
  });
});

describe("groupAvatarPlaces", () => {
  it("sets two members corner to corner and four as a square", () => {
    expect(groupAvatarPlaces(2, 36)).toEqual([
      { x: 0, y: 0, size: 24 },
      { x: 12, y: 12, size: 24 },
    ]);
    expect(groupAvatarPlaces(4, 36).map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [16, 0],
      [0, 16],
      [16, 16],
    ]);
  });
});

describe("starting look", () => {
  it("starts a new bot on its id's body in an ink other than black", () => {
    for (let run = 0; run < 20; run += 1) {
      const { id, look } = startingBotMarkLook();
      expect(look.shape).toBe(botMarkShapeFor(id));
      expect(look.ink).not.toBe("neutral");
    }
  });

  it("lets a body with an ink of its own bring it", () => {
    expect(withBotMarkShape({ shape: "blob", ink: "blue" }, "pumpkin")).toEqual({
      shape: "pumpkin",
      ink: "orange",
    });
    expect(withBotMarkShape({ shape: "blob", ink: "blue" }, "star")).toEqual({
      shape: "star",
      ink: "blue",
    });
  });
});
