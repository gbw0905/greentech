import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createServer } from "vite";

test("subscription emails embed the official wordmark in the Resend payload", async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { sendTemplateEmail } = await vite.ssrLoadModule("/src/infrastructure/email/send-email.ts");
  const wordmark = await readFile(new URL("../public/email/gbw-official-wordmark-hq.jpg", import.meta.url));
  const originalKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "re_test";
  t.after(() => {
    if (originalKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalKey;
  });

  let payload;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).pathname, "/emails");
    payload = JSON.parse(options.body);
    return Response.json({ id: "test-message" });
  });

  for (const template of ["alert-confirm", "policy-alert"]) {
    await sendTemplateEmail(template, "subscriber@example.test");
    assert.equal(payload.attachments.length, 1);
    const [logo] = payload.attachments;
    assert.ok(logo.content_id);
    assert.ok(payload.html.includes(`src="cid:${logo.content_id}"`));
    assert.equal(logo.content_type, "image/jpeg");
    assert.deepEqual(Buffer.from(logo.content, "base64"), wordmark);
    assert.ok(!payload.text.includes("cid:"));
  }

  await sendTemplateEmail("daily-flyer", "editor@example.test");
  assert.ok(!payload.attachments?.length);
  assert.ok(payload.html.includes("https://www.globalbioenergywatch.org/email/gbw-official-wordmark-hq.jpg"));
});
