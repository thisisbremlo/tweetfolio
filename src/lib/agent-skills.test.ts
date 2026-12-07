import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { SKILL_DESCRIPTION, SKILL_PATH, agentSkillsIndex, skillMarkdown } from "@/lib/agent-skills";
import { SITE_NAME } from "@/lib/seo";

type Entry = {
  name: string;
  type: string;
  description: string;
  url: string;
  digest: string;
};

const read = async () =>
  JSON.parse(await agentSkillsIndex()) as { $schema: string; skills: Entry[] };

describe("the agent skills index", () => {
  it("names the schema version it is written in, and lists one skill", async () => {
    const index = await read();

    expect(index.$schema).toBe("https://schemas.agentskills.io/discovery/0.2.0/schema.json");
    expect(index.skills).toHaveLength(1);
    expect(Object.keys(index.skills[0]!).sort()).toEqual([
      "description",
      "digest",
      "name",
      "type",
      "url",
    ]);
  });

  it("points at the skill it actually serves, as a single Markdown file", async () => {
    const entry = (await read()).skills[0]!;

    expect(entry.name).toBe(SITE_NAME);
    expect(entry.type).toBe("skill-md");
    expect(entry.url).toBe(SKILL_PATH);
    expect(entry.description).toBe(SKILL_DESCRIPTION);
  });

  it("digests the bytes it serves, in the format a client verifies", async () => {
    const entry = (await read()).skills[0]!;
    const hex = createHash("sha256").update(skillMarkdown(), "utf8").digest("hex");

    expect(entry.digest).toBe(`sha256:${hex}`);
    expect(entry.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("carries the frontmatter a SKILL.md needs, saying what the index says", () => {
    const text = skillMarkdown();

    expect(text.startsWith(`---\nname: ${SITE_NAME}\ndescription: `)).toBe(true);
    expect(JSON.parse(text.split("\n")[2]!.replace(/^description: /, ""))).toBe(SKILL_DESCRIPTION);
    expect(SITE_NAME).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(SKILL_DESCRIPTION.length).toBeLessThanOrEqual(1024);
  });
});
