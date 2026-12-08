// node scripts/test-form.js — website form: key check, required fields, field whitelist, tenant scoping
const assert = require("assert");
const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
mongoose.plugin(require("../utils/tenantScope").tenantScopePlugin);
const { MongoMemoryServer } = require("mongodb-memory-server");

(async () => {
  const db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  const Tenant = require("../models/Tenant");
  const FormResponse = require("../models/FormResponse");
  const { runWithTenant } = require("../utils/tenantScope");
  const _id = new mongoose.Types.ObjectId();
  const keyHash = crypto.createHash("sha256").update("k1").digest("hex");
  await Tenant.collection.insertOne({ _id, apiKeys: [{ name: "Site", keyHash, keyPrefix: "k1", active: true, fields: [{ key: "email", label: "Email", required: true }] }] });

  const app = express();
  app.use("/api/public", require("../routes/publicFormRoutes"));
  app.use(require("../middleware/errorHandler").errorHandler);
  const server = app.listen(0);
  const post = (key, body) =>
    fetch(`http://localhost:${server.address().port}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": key, Origin: "https://some-gym.in" },
      body: JSON.stringify(body),
    });

  assert.equal((await post("bad", { name: "A", phone: "1" })).status, 401);
  assert.equal((await post("k1", { name: "A", phone: "1" })).status, 400);
  const ok = await post("k1", { name: "A", phone: "1", email: "a@b.c", status: "joined", budget: "x" });
  assert.equal(ok.status, 201);
  assert.equal(ok.headers.get("access-control-allow-origin"), "*");
  const row = await FormResponse.findOne().lean();
  assert.deepEqual([row.status, row.source, row.budget, String(row.tenantId)], ["new", "Site", undefined, String(_id)]);
  await runWithTenant(new mongoose.Types.ObjectId(), async () => assert.equal(await FormResponse.findOne({ _id: row._id }), null));

  console.log("form tests passed");
  server.close();
  await mongoose.disconnect();
  await db.stop();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
