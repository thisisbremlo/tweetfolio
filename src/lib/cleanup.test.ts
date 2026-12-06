import { describe, expect, it } from "vitest";

import { filesOfPost, leftoverFolders } from "@/lib/cleanup.server";

const ids = new Set(["123", "456"]);

describe("leftoverFolders", () => {
  it("keeps the files of a post that is still in Notion", () => {
    expect(leftoverFolders(["media/studio/123/1-photo.webp"], ids)).toEqual([]);
  });

  it("counts a folder whose post has left Notion, file by file", () => {
    const folders = leftoverFolders(
      ["media/studio/999/1-photo.webp", "media/studio/999/2-photo.webp"],
      ids,
    );
    expect(folders).toEqual([{ folder: "media/studio/999", id: "999", files: 2 }]);
  });

  it("groups each author's posts apart and sorts the answer", () => {
    const folders = leftoverFolders(
      ["media/zoe/999/a.webp", "media/ada/888/a.webp", "media/zoe/999/b.webp"],
      ids,
    );
    expect(folders.map((folder) => folder.folder)).toEqual(["media/ada/888", "media/zoe/999"]);
  });

  it("ignores anything outside a post's folder", () => {
    const files = [
      "README.md",
      "media/loose-file.webp",
      "media/studio/123/../notes.txt",
      "media/studio",
    ];
    expect(leftoverFolders(files, new Set())).toEqual([]);
  });

  it("never treats a file two levels deep as a card", () => {
    expect(leftoverFolders(["media/studio/123.webp"], new Set())).toEqual([]);
  });
});

describe("filesOfPost", () => {
  const paths = ["media/studio/123/1.webp", "media/studio/123/2.webp", "media/other/456/1.webp"];

  it("finds one post's folder and every file in it", () => {
    expect(filesOfPost(paths, "123")).toEqual({
      folder: "media/studio/123",
      paths: ["media/studio/123/1.webp", "media/studio/123/2.webp"],
    });
  });

  it("answers with nothing for a post that has no folder", () => {
    expect(filesOfPost(paths, "999")).toEqual({ folder: null, paths: [] });
  });
});
