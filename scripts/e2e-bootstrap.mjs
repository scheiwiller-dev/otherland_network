#!/usr/bin/env node
/**
 * Claim Administrator, upload user_node Wasm, and seed directory nodes for E2E.
 * Uses the same deterministic Ed25519 identities as `?e2eUser=`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { Ed25519KeyIdentity } from '@icp-sdk/core/identity';
import { IDL } from '@icp-sdk/core/candid';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = process.env.E2E_REPLICA_URL || 'http://127.0.0.1:8000';
const DIRECTORY_FILL_COUNT = Number(process.env.E2E_DIRECTORY_NODES || 21);

function e2eSeedFor(name) {
    const seed = new Uint8Array(32);
    const text = `otherland-e2e:${String(name || '').trim().toLowerCase()}`;
    for (let i = 0; i < 32; i += 1) {
        seed[i] = (text.charCodeAt(i % text.length) + i * 17) & 0xff;
    }
    return seed;
}

function identityFor(name) {
    return Ed25519KeyIdentity.generate(e2eSeedFor(name));
}

function canisterIds() {
    const file = path.join(ROOT, '.icp/cache/mappings/local.ids.json');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function userNodeWasm() {
    const hash = fs.readFileSync(path.join(ROOT, '.icp/cache/artifacts/.refs/user_node'), 'utf8').trim();
    return fs.readFileSync(path.join(ROOT, '.icp/cache/artifacts/.modules', `${hash}.wasm`));
}

function setupToken() {
    const logFile = path.join(ROOT, '.icp/cache/networks/local/network-launcher/stdout.log');
    const stderrFile = path.join(ROOT, '.icp/cache/networks/local/network-launcher/stderr.log');
    const blobs = [logFile, stderrFile]
        .filter((file) => fs.existsSync(file))
        .map((file) => fs.readFileSync(file, 'utf8'))
        .join('\n');
    const match = blobs.match(/Administrator one-time admin setup token:\s*([0-9a-f]+)/i);
    if (match) return match[1];
    return '';
}

async function tokenFromCanisterLogs() {
    const { execFileSync } = await import('node:child_process');
    const output = execFileSync('icp', ['canister', 'logs', 'administrator'], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, DO_NOT_TRACK: '1', PATH: process.env.PATH },
    });
    const match = output.match(/Administrator one-time admin setup token:\s*([0-9a-f]+)/i);
    return match ? match[1] : '';
}

const administratorIdl = ({ IDL: idl }) => {
    const Result = idl.Variant({ ok: idl.Null, err: idl.Text });
    const ResultPrincipal = idl.Variant({ ok: idl.Principal, err: idl.Text });
    return idl.Service({
        claimAdmin: idl.Func([idl.Text], [Result], []),
        isAdminConfigured: idl.Func([], [idl.Bool], ['query']),
        uploadWasmModule: idl.Func([idl.Vec(idl.Nat8)], [Result], []),
        requestCanister: idl.Func([], [ResultPrincipal], []),
        listNodes: idl.Func([idl.Nat, idl.Nat], [idl.Record({
            items: idl.Vec(idl.Record({
                canisterId: idl.Principal,
                owner: idl.Principal,
            })),
            total: idl.Nat,
            hasMore: idl.Bool,
        })], ['query']),
    });
};

async function actorFor(identity, canisterId) {
    const agent = await HttpAgent.create({ host: HOST, identity });
    await agent.fetchRootKey();
    return Actor.createActor(administratorIdl, { agent, canisterId });
}

function unwrap(result, label) {
    if (result && typeof result === 'object' && 'err' in result) {
        throw new Error(`${label}: ${result.err}`);
    }
    return result?.ok ?? result;
}

async function main() {
    const ids = canisterIds();
    const alice = identityFor('alice');
    const admin = await actorFor(alice, ids.administrator);

    const configured = await admin.isAdminConfigured();
    if (!configured) {
        const token = setupToken() || await tokenFromCanisterLogs();
        if (!token) throw new Error('Could not read the Administrator setup token from local logs.');
        unwrap(await admin.claimAdmin(token), 'claimAdmin');
        console.log(`Claimed Administrator admin as Alice (${alice.getPrincipal().toText()})`);
    } else {
        console.log('Administrator admin already claimed');
    }

    unwrap(await admin.uploadWasmModule([...userNodeWasm()]), 'uploadWasmModule');
    console.log('Uploaded user_node Wasm to Administrator');

    const page = await admin.listNodes(0, 50);
    const total = Number(page.total || 0);
    if (total < DIRECTORY_FILL_COUNT) {
        for (let i = 1; i <= DIRECTORY_FILL_COUNT; i += 1) {
            const name = `dir${String(i).padStart(2, '0')}`;
            const identity = identityFor(name);
            const actor = await actorFor(identity, ids.administrator);
            const created = await actor.requestCanister();
            if (created?.err && !String(created.err).includes('already')) {
                throw new Error(`requestCanister ${name}: ${created.err}`);
            }
        }
        console.log(`Seeded directory nodes up to ${DIRECTORY_FILL_COUNT}`);
    } else {
        console.log(`Directory already has ${total} nodes`);
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
