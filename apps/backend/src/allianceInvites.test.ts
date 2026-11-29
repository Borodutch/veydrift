import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { recoverMessageAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BackendConfig } from "./config";
import { ChainSyncService } from "./chainSync";
import {
  aggregatePaidAllianceInviteCounts,
  paidAllianceInviteCapabilities,
  buildPaidAllianceInviteAuthorization,
  paidAllianceInviteLogRanges,
  paidAllianceAuthorizationHash,
  paidAllianceInviteCommitment,
  PaidAllianceInviteRateLimiter,
  PaidAllianceInviteSecretStore,
  paidAllianceInviteRecoveryMessage,
  paidAllianceInviteSecretRecordAad,
  paidAllianceInviteStoreMessage,
  resolvePaidAllianceInvite,
  type PaidAllianceInviteState,
} from "./allianceInvites";
import { createRequestHandler } from "./server";

const signerKey = "0x1111111111111111111111111111111111111111111111111111111111111111";
const inviteAddress = "0x8888888888888888888888888888888888888888";
const invitee = "0x3333333333333333333333333333333333333333";
const secret = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const state: PaidAllianceInviteState = {
  allianceId: 7n,
  purchaser: "0x2222222222222222222222222222222222222222",
  settlementPrice: 10n,
  purchasedAt: 100n,
  redeemed: false,
};

function config(): BackendConfig {
  return {
    chainId: 84532,
    deploymentMode: "test",
    gameContractAddress: "0x4444444444444444444444444444444444444444",
    indexDbPath: ":memory:",
    indexFromBlock: 0n,
    missionResolutionEnabled: false,
    paidAllianceInviteAddress: inviteAddress,
    paidAllianceInviteSignerPrivateKey: signerKey,
    qaSyntheticStationedDefenders: false,
    randomnessCommitmentStorePath: ".data/test-randomness.json",
    resourceTokenAddresses: {},
    rpcSource: "custom-url",
    rpcUrl: "https://example.invalid/rpc",
    wsRpcSource: "missing",
  };
}

// Route-only fixtures inject chain-sync without a backfiller so no polling/RPC escapes the test.
describe("paid alliance invites", () => {
  test("reports signing and recovery capabilities independently of public indexing", () => {
    const publicConfig: BackendConfig = {
      ...config(),
      paidAllianceInviteIndexFromBlock: 0n,
      allianceContractAddress: inviteAddress,
    };
    delete publicConfig.paidAllianceInviteSignerPrivateKey;
    expect(paidAllianceInviteCapabilities(publicConfig)).toEqual({ redemption: false, recovery: false });
    expect(paidAllianceInviteCapabilities({ ...publicConfig, paidAllianceInviteSignerPrivateKey: signerKey }))
      .toEqual({ redemption: true, recovery: false });
    const recoveryConfig: BackendConfig = { ...publicConfig, paidAllianceInviteEncryptionKey: signerKey, paidAllianceInviteSecretStorePath: ":memory:" };
    expect(paidAllianceInviteCapabilities(recoveryConfig)).toEqual({ redemption: false, recovery: true });
    expect(paidAllianceInviteCapabilities({ ...recoveryConfig, paidAllianceInviteSignerPrivateKey: signerKey }))
      .toEqual({ redemption: true, recovery: true });
    delete recoveryConfig.rpcUrl;
    expect(paidAllianceInviteCapabilities(recoveryConfig))
      .toEqual({ redemption: false, recovery: false });
  });

  test("public-only configuration resolves invites but refuses private operations", async () => {
    let reads = 0;
    const publicConfig = config();
    delete publicConfig.paidAllianceInviteSignerPrivateKey;
    const handler = createRequestHandler({
      config: { ...publicConfig, paidAllianceInviteIndexFromBlock: 0n },
      paidAllianceInviteReader: {
        invite: async () => { reads += 1; return state; },
        canRecoverAllianceInvites: async () => true,
      },
      role: "writer",
      chainSync: new ChainSyncService(config(), undefined),
    });
    for (const operation of ["resolve", "redeem", "store", "recover"]) {
      const response = await handler(new Request(`http://test/alliance-invites/${operation}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret, invitee }),
      }));
      expect(response.status).toBe(operation === "resolve" ? 200 : 503);
    }
    expect(reads).toBe(1);
  });

  test("counts remaining and redeemed private invites by alliance", () => {
    expect(aggregatePaidAllianceInviteCounts([1n, 1n, 1n, 2n], [1n, 2n])).toEqual(new Map([
      ["1", { remaining: 2, used: 1 }],
      ["2", { remaining: 0, used: 1 }],
    ]));
  });

  test("pages paid-invite logs within the self-hosted RPC range", () => {
    expect(paidAllianceInviteLogRanges(100n, 100_100n, 90_000n)).toEqual([
      { fromBlock: 100n, toBlock: 90_100n },
      { fromBlock: 90_101n, toBlock: 100_100n },
    ]);
  });

  test("keeps the secret off chain and signs a recipient- and expiry-bound commitment", async () => {
    const authorization = await buildPaidAllianceInviteAuthorization(config(), secret, invitee, state, 1_000n);
    expect(authorization.commitment).toBe(paidAllianceInviteCommitment(secret));
    expect(authorization.expiresAt).toBe("1600");
    const hash = paidAllianceAuthorizationHash(84532, inviteAddress, authorization.commitment, invitee, 1_600n);
    expect(await recoverMessageAddress({ message: { raw: hash }, signature: authorization.signature }))
      .toBe(privateKeyToAccount(signerKey).address);
    expect(JSON.stringify(authorization)).not.toContain(secret);
  });

  test("rejects invalid and redeemed states without expiring unused links", () => {
    expect(() => paidAllianceInviteCommitment("guessable")).toThrow("32-byte high-entropy");
    expect(resolvePaidAllianceInvite(secret, { ...state, allianceId: 0n }).status).toBe("invalid");
    expect(resolvePaidAllianceInvite(secret, { ...state, redeemed: true }).status).toBe("redeemed");
    expect(resolvePaidAllianceInvite(secret, state).status).toBe("active");
  });

  test("bounds repeated redemption attempts", () => {
    const limiter = new PaidAllianceInviteRateLimiter(2, 1_000);
    expect(limiter.consume("client", 0)).toBe(true);
    expect(limiter.consume("client", 1)).toBe(true);
    expect(limiter.consume("client", 2)).toBe(false);
    expect(limiter.consume("client", 1_000)).toBe(true);
  });

  test("serves resolution and redemption without persisting the secret", async () => {
    const handler = createRequestHandler({
      config: config(),
      paidAllianceInviteReader: {
        invite: async () => state,
        canRecoverAllianceInvites: async () => true,
      },
      role: "writer",
      chainSync: new ChainSyncService(config(), undefined),
    });
    const resolution = await handler(new Request("http://test/alliance-invites/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret }),
    }));
    expect(resolution.status).toBe(200);
    expect((await resolution.json()).status).toBe("active");

    const redemption = await handler(new Request("http://test/alliance-invites/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, invitee }),
    }));
    expect(redemption.status).toBe(200);
    const body = await redemption.json();
    expect(body.signature).toMatch(/^0x[0-9a-f]{130}$/);
    expect(JSON.stringify(body)).not.toContain(secret);
  });

  test("keys the redemption limit on X-Real-IP, not a client-sent X-Forwarded-For", async () => {
    const previous = process.env.VEYDRIFT_TRUST_PROXY_HEADERS;
    process.env.VEYDRIFT_TRUST_PROXY_HEADERS = "true";
    try {
      const handler = createRequestHandler({
        config: config(),
        paidAllianceInviteReader: {
          invite: async () => state,
          canRecoverAllianceInvites: async () => true,
        },
        role: "writer",
        chainSync: new ChainSyncService(config(), undefined),
      });
      const redeem = (realIp: string, forwarded: string) => handler(new Request("http://test/alliance-invites/redeem", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": realIp, "x-forwarded-for": `${forwarded},${realIp}, 172.70.0.1` },
        body: "{}",
      }));
      for (let index = 0; index < 10; index += 1) {
        expect((await redeem("198.51.100.7", `1.2.3.${index}`)).status).not.toBe(429);
      }
      expect((await redeem("198.51.100.7", "1.2.3.99")).status).toBe(429);
      expect((await redeem("198.51.100.8", "1.2.3.99")).status).not.toBe(429);
    } finally {
      if (previous === undefined) delete process.env.VEYDRIFT_TRUST_PROXY_HEADERS;
      else process.env.VEYDRIFT_TRUST_PROXY_HEADERS = previous;
    }
  });

  test("encrypts recoverable secrets at rest and requires a signed officer/owner viewer", async () => {
    const directory = mkdtempSync(join(tmpdir(), "veydrift-paid-invite-"));
    try {
      const path = join(directory, "invites.json");
      const purchaserAccount = privateKeyToAccount("0x2222222222222222222222222222222222222222222222222222222222222222");
      const purchaserState = { ...state, purchaser: purchaserAccount.address };
      const commitment = paidAllianceInviteCommitment(secret);
      const storeSignature = await purchaserAccount.signMessage({
        message: paidAllianceInviteStoreMessage(purchaserAccount.address, commitment),
      });
      const store = new PaidAllianceInviteSecretStore(path, `0x${"44".repeat(32)}`);
      await store.store(secret, purchaserAccount.address, storeSignature, purchaserState);
      expect(readFileSync(path, "utf8")).not.toContain(secret);
      store.close();

      const recoverySignature = await purchaserAccount.signMessage({
        message: paidAllianceInviteRecoveryMessage(purchaserAccount.address),
      });
      const restarted = new PaidAllianceInviteSecretStore(path, `0x${"55".repeat(32)}`, [`0x${"44".repeat(32)}`]);
      expect(await restarted.recoverForViewer(purchaserAccount.address, recoverySignature, async () => true))
        .toEqual([{ commitment, secret }]);

      const attacker = privateKeyToAccount("0x3333333333333333333333333333333333333333333333333333333333333333");
      const attackerSignature = await attacker.signMessage({
        message: paidAllianceInviteRecoveryMessage(purchaserAccount.address),
      });
      await expect(restarted.recoverForViewer(purchaserAccount.address, attackerSignature, async () => true))
        .rejects.toThrow("Invalid alliance officer authorization");
      restarted.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("rejects cross-purchaser encrypted-row substitution through recovery", async () => {
    const directory = mkdtempSync(join(tmpdir(), "veydrift-paid-invite-swap-"));
    try {
      const path = join(directory, "invites.sqlite");
      const encryptionKey = `0x${"44".repeat(32)}`;
      const victim = privateKeyToAccount("0x2222222222222222222222222222222222222222222222222222222222222222");
      const attacker = privateKeyToAccount("0x3333333333333333333333333333333333333333333333333333333333333333");
      const attackerSecret = `0x${"bb".repeat(32)}` as const;
      const victimCommitment = paidAllianceInviteCommitment(secret);
      const attackerCommitment = paidAllianceInviteCommitment(attackerSecret);
      const store = new PaidAllianceInviteSecretStore(path, encryptionKey);
      await store.store(secret, victim.address, await victim.signMessage({
        message: paidAllianceInviteStoreMessage(victim.address, victimCommitment),
      }), { ...state, purchaser: victim.address });
      await store.store(attackerSecret, attacker.address, await attacker.signMessage({
        message: paidAllianceInviteStoreMessage(attacker.address, attackerCommitment),
      }), { ...state, purchaser: attacker.address });
      store.close();

      const database = new Database(path);
      const victimCiphertext = database.query(`
        SELECT ciphertext, iv, tag FROM paid_alliance_invite_secrets WHERE commitment = ?
      `).get(victimCommitment) as { ciphertext: string; iv: string; tag: string };
      database.query(`
        UPDATE paid_alliance_invite_secrets SET ciphertext = ?, iv = ?, tag = ? WHERE commitment = ?
      `).run(victimCiphertext.ciphertext, victimCiphertext.iv, victimCiphertext.tag, attackerCommitment);
      database.close();

      const restarted = new PaidAllianceInviteSecretStore(path, encryptionKey);
      const handler = createRequestHandler({
        config: config(),
        paidAllianceInviteReader: {
          invite: async () => ({ ...state, purchaser: attacker.address }),
          canRecoverAllianceInvites: async () => true,
        },
        paidAllianceInviteSecretStore: restarted,
        role: "writer",
        chainSync: new ChainSyncService(config(), undefined),
      });
      const response = await handler(new Request("http://test/alliance-invites/recover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          viewer: attacker.address,
          signature: await attacker.signMessage({
            message: paidAllianceInviteRecoveryMessage(attacker.address),
          }),
        }),
      }));
      const body = await response.text();
      expect(response.status).toBe(400);
      expect(body).not.toContain(secret);
      restarted.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("rejects authenticated plaintext that does not match its row commitment", async () => {
    const directory = mkdtempSync(join(tmpdir(), "veydrift-paid-invite-commitment-"));
    try {
      const path = join(directory, "invites.sqlite");
      const keyHex = `0x${"44".repeat(32)}`;
      const purchaser = privateKeyToAccount("0x2222222222222222222222222222222222222222222222222222222222222222");
      const commitment = paidAllianceInviteCommitment(secret);
      const store = new PaidAllianceInviteSecretStore(path, keyHex);
      await store.store(secret, purchaser.address, await purchaser.signMessage({
        message: paidAllianceInviteStoreMessage(purchaser.address, commitment),
      }), { ...state, purchaser: purchaser.address });
      store.close();

      const { createCipheriv, randomBytes } = await import("node:crypto");
      const wrongSecret = `0x${"bb".repeat(32)}`;
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", Buffer.from(keyHex.slice(2), "hex"), iv);
      cipher.setAAD(paidAllianceInviteSecretRecordAad(commitment, purchaser.address));
      const ciphertext = Buffer.concat([cipher.update(wrongSecret, "utf8"), cipher.final()]);
      const database = new Database(path);
      database.query(`
        UPDATE paid_alliance_invite_secrets SET ciphertext = ?, iv = ?, tag = ? WHERE commitment = ?
      `).run(
        ciphertext.toString("base64"),
        iv.toString("base64"),
        cipher.getAuthTag().toString("base64"),
        commitment,
      );
      database.close();

      const restarted = new PaidAllianceInviteSecretStore(path, keyHex);
      await expect(restarted.recoverForViewer(purchaser.address, await purchaser.signMessage({
        message: paidAllianceInviteRecoveryMessage(purchaser.address),
      }), async () => true)).rejects.toThrow("cannot be decrypted");
      restarted.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("recovery returns active links only to current officers/owners", async () => {
    const directory = mkdtempSync(join(tmpdir(), "veydrift-paid-invite-filter-"));
    try {
      const path = join(directory, "invites.sqlite");
      const purchaser = privateKeyToAccount("0x2222222222222222222222222222222222222222222222222222222222222222");
      const otherPurchaser = privateKeyToAccount("0x4444444444444444444444444444444444444444444444444444444444444444");
      const secrets = [secret, `0x${"bb".repeat(32)}`, `0x${"cc".repeat(32)}`] as const;
      const commitments = secrets.map(paidAllianceInviteCommitment);
      const states = new Map([
        [commitments[0], { ...state, purchaser: purchaser.address }],
        [commitments[1], { ...state, purchaser: purchaser.address, redeemed: true }],
        [commitments[2], { ...state, purchaser: otherPurchaser.address }],
      ]);
      const store = new PaidAllianceInviteSecretStore(path, `0x${"44".repeat(32)}`);
      for (const [index, inviteSecret] of secrets.entries()) {
        const commitment = commitments[index]!;
        const recordPurchaser = index === 2 ? otherPurchaser : purchaser;
        await store.store(inviteSecret, recordPurchaser.address, await recordPurchaser.signMessage({
          message: paidAllianceInviteStoreMessage(recordPurchaser.address, commitment),
        }), states.get(commitment)!);
      }
      const handler = createRequestHandler({
        config: config(),
        paidAllianceInviteReader: {
          invite: async (commitment) => states.get(commitment)!,
          canRecoverAllianceInvites: async (_viewer, allianceId) => allianceId === state.allianceId,
        },
        paidAllianceInviteSecretStore: store,
        role: "writer",
        chainSync: new ChainSyncService(config(), undefined),
      });
      const response = await handler(new Request("http://test/alliance-invites/recover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          viewer: purchaser.address,
          signature: await purchaser.signMessage({
            message: paidAllianceInviteRecoveryMessage(purchaser.address),
          }),
        }),
      }));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.invites).toEqual(expect.arrayContaining([
        expect.objectContaining({ commitment: commitments[0], secret: secrets[0], status: "active" }),
        expect.objectContaining({ commitment: commitments[2], secret: secrets[2], status: "active" }),
      ]));
      expect(body.invites).toHaveLength(2);
      expect(JSON.stringify(body)).not.toContain(secrets[1]);

      const member = privateKeyToAccount("0x3333333333333333333333333333333333333333333333333333333333333333");
      const memberHandler = createRequestHandler({
        config: config(),
        paidAllianceInviteReader: {
          invite: async (commitment) => states.get(commitment)!,
          canRecoverAllianceInvites: async () => false,
        },
        paidAllianceInviteSecretStore: store,
        role: "writer",
        chainSync: new ChainSyncService(config(), undefined),
      });
      const denied = await memberHandler(new Request("http://test/alliance-invites/recover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          viewer: member.address,
          signature: await member.signMessage({
            message: paidAllianceInviteRecoveryMessage(member.address),
          }),
        }),
      }));
      expect(denied.status).toBe(200);
      expect((await denied.json()).invites).toEqual([]);
      store.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
