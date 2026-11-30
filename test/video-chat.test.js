const { test } = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Pedra, PedraApiError } = require("../dist/index.js");

const chat = (over = {}) => ({
  videoChatId: "c1",
  propertyId: "p1",
  appUrl: "https://app.pedra.ai/?projectId=p1",
  status: "processing",
  stage: "start",
  etaSeconds: 200,
  videoUrl: null,
  lastReply: null,
  proposals: [],
  creditsForNextChange: 10,
  versions: [],
  messages: [],
  ...over,
});

function recordingFetch(answer) {
  const calls = [];
  const fn = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    const out = answer(url, body, calls.length);
    const code = out.httpStatus || 200;
    return { ok: code < 300, status: code, text: async () => JSON.stringify(out.json ?? out) };
  };
  fn.calls = calls;
  return fn;
}

test("createVideoChat posts the material and returns the chat", async () => {
  const fetch = recordingFetch(() => chat());
  const pedra = new Pedra("k", { fetch });
  const res = await pedra.createVideoChat({ message: "Reel, upbeat", videoUrls: ["https://v/1.mp4"], propertyName: "Mayor 3" });
  assert.equal(fetch.calls[0].url, "https://app.pedra.ai/api/create_video_chat");
  assert.deepEqual(fetch.calls[0].body, { apiKey: "k", message: "Reel, upbeat", videoUrls: ["https://v/1.mp4"], propertyName: "Mayor 3" });
  assert.equal(res.videoChatId, "c1");
  assert.equal(res.status, "processing");
  assert.ok(res.raw);
});

test("send, get, confirm and restore hit their endpoints", async () => {
  const fetch = recordingFetch(() => chat({ status: "ready" }));
  const pedra = new Pedra("k", { fetch });
  await pedra.sendVideoChatMessage({ videoChatId: "c1", message: "shorter" });
  await pedra.getVideoChat("c1", { waitSeconds: 10 });
  await pedra.confirmVideoChatProposal("c1", "pr1");
  await pedra.restoreVideoChatVersion("c1", "v1");
  assert.deepEqual(
    fetch.calls.map((c) => [c.url.replace("https://app.pedra.ai/api", ""), c.body]),
    [
      ["/video_chat_message", { apiKey: "k", videoChatId: "c1", message: "shorter" }],
      ["/video_chat_status", { apiKey: "k", videoChatId: "c1", waitSeconds: 10 }],
      ["/video_chat_confirm", { apiKey: "k", videoChatId: "c1", proposalId: "pr1" }],
      ["/video_chat_restore", { apiKey: "k", videoChatId: "c1", versionId: "v1" }],
    ],
  );
});

test("waitForVideoChat long-polls until the chat is no longer processing", async () => {
  const fetch = recordingFetch((url, body, n) => chat({ status: n < 3 ? "processing" : "ready", videoUrl: n < 3 ? null : "https://r.mp4", lastReply: n < 3 ? null : "Here it is" }));
  const pedra = new Pedra("k", { fetch });
  const res = await pedra.waitForVideoChat("c1");
  assert.equal(res.status, "ready");
  assert.equal(res.lastReply, "Here it is");
  assert.equal(fetch.calls.length, 3);
  assert.ok(fetch.calls.every((c) => c.body.waitSeconds === 45));
});

test("a busy chat is a 409 PedraApiError", async () => {
  const fetch = recordingFetch(() => ({ httpStatus: 409, json: { error: "Still working on the last message" } }));
  const pedra = new Pedra("k", { fetch });
  await assert.rejects(pedra.sendVideoChatMessage({ videoChatId: "c1", message: "x" }), (e) => e instanceof PedraApiError && e.status === 409);
});

test("addLocalVideos streams each file through a video upload link, in order", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pedra-videos-"));
  const a = path.join(dir, "a.mov");
  const b = path.join(dir, "b.mp4");
  fs.writeFileSync(a, Buffer.alloc(3000, 1));
  fs.writeFileSync(b, Buffer.alloc(5000, 2));
  const bad = path.join(dir, "notes.txt");
  fs.writeFileSync(bad, "x");

  // Stands in for the upload page and the bucket's presigned PUT.
  const seen = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks);
      seen.push({ method: req.method, url: req.url, type: req.headers["content-type"], length: req.headers["content-length"], bytes: raw.length, body: req.method === "POST" ? JSON.parse(raw) : null });
      res.setHeader("Content-Type", "application/json");
      if (req.url.endsWith("/presign")) {
        const key = `chat-uploads/k${seen.length}.${JSON.parse(raw).contentType === "video/quicktime" ? "mov" : "mp4"}`;
        return res.end(JSON.stringify({ imageId: key, putUrl: `http://127.0.0.1:${server.address().port}/put/${key}` }));
      }
      if (req.url.endsWith("/complete")) return res.end(JSON.stringify({ imageId: JSON.parse(raw).imageId, kind: "video" }));
      res.end("");
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const page = `http://127.0.0.1:${server.address().port}/upload/tok`;
  try {
    const apiCalls = [];
    const fetch = async (url, init) => {
      if (url.startsWith("https://app.pedra.ai/api/")) {
        apiCalls.push(JSON.parse(init.body));
        return { ok: true, status: 200, text: async () => JSON.stringify({ uploadUrl: `${page}?lang=es`, propertyId: "p1", type: "video" }) };
      }
      return globalThis.fetch(url, init);
    };
    const pedra = new Pedra("k", { fetch });
    const res = await pedra.addLocalVideos("p1", [a, bad, b]);

    assert.deepEqual(apiCalls, [{ apiKey: "k", propertyId: "p1", type: "video" }]);
    assert.deepEqual(res.added.map((x) => x.path), [a, b]);
    assert.equal(res.failed.length, 1);
    assert.equal(res.failed[0].path, bad);
    const puts = seen.filter((s) => s.method === "PUT");
    assert.deepEqual(puts.map((p) => [p.type, Number(p.length), p.bytes]), [["video/quicktime", 3000, 3000], ["video/mp4", 5000, 5000]]);
    const completes = seen.filter((s) => s.url.endsWith("/complete")).map((s) => s.body);
    assert.deepEqual(completes.map((c) => [c.name, c.order]), [["a.mov", 0], ["b.mp4", 2]]);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
