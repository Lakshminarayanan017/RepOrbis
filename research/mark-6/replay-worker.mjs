import { fixtures } from "../../apps/worker/fixtures.ts";

// Credentials travel through the parent IPC channel, never command arguments.
process.once("message", async ({ port, token, interrupt }) => {
  const send = async (body) => {
    const response = await fetch("http://127.0.0.1:" + port + "/worker", {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error("Replay rejected");
    return response.json();
  };
  const claim = await send({ action: "claim" });
  if (!claim.ticket) throw Error("Expected a lease");
  if (interrupt) {
    process.send(claim);
    return;
  }
  const snapshot = [...fixtures().values()].find(
    (s) => s.profile === claim.profile,
  );
  if (!snapshot) throw Error("Unknown profile");
  const result = await send({ ...claim, action: "publish", snapshot });
  process.send(result, () => process.disconnect());
});
