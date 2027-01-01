# Open Directory Standard

The Open Directory Standard lets any ICP canister act as a directory in the Otherland client. The built-in Otherland directory is the `administrator` canister. Community canisters can implement the same query interface and be added as alternative directories.

The name `cardinal` is reserved for a future autonomous world-stewardship system. It is not a directory canister.

## Goals

- Keep discovery cheap: every required method is a `query` call and costs 0 cycles.
- Keep the interface small enough for a community canister to implement.
- Let the client read a directory name and description automatically.
- Allow richer directories, including `administrator`, to keep extra features such as node provisioning, a WASM release registry, and admin management.

## Protocol version

`protocolVersion` is the text `"1.1.0"` for this revision.

## Required query methods

### `getDirectoryInfo() : async DirectoryInfo`

Returns directory metadata:

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | `text` | Display name. The default Otherland directory returns `"Otherland"`. |
| `description` | `text` | Short human-readable summary. |
| `protocolVersion` | `text` | Open Directory Standard version. |
| `capabilities.provisioning` | `bool` | `true` when the directory can create node canisters. |
| `capabilities.wasmRegistry` | `bool` | `true` when the directory stores a user-node WASM module. |
| `capabilities.adminManagement` | `bool` | `true` when the directory has administrator controls. |

A minimal community directory can return all capability flags as `false`.

### `listNodes(offset : nat, limit : nat) : async DirectoryPage`

Returns a page of nodes or worlds the caller is allowed to see. `limit` defaults to 20 and is clamped to 50. The page record is `{ items; total; offset; limit; hasMore }`. Each item includes:

| Field | Type | Meaning |
| --- | --- | --- |
| `canisterId` | `principal` | Node or world canister. |
| `owner` | `principal` | Owner principal. |
| `isPublic` | `bool` | Whether the node admits public visitors. |
| `username` | `text` | Owner display name, or the owner principal text. |
| `title` | `opt text` | Optional node title. |

### `getNode(canisterId : principal) : async opt DirectoryNode`

Returns one registered node when it exists and the caller may inspect it. Otherwise returns `null`.

## Candid

The canonical interface is in [`open-directory-standard.did`](./open-directory-standard.did). Motoko types live in `src/otherland_network/common/openDirectory.mo`.

```candid
type DirectoryPage = record {
  items : vec DirectoryNode;
  total : nat;
  offset : nat;
  limit : nat;
  hasMore : bool;
};

service : {
  getDirectoryInfo : () -> (DirectoryInfo) query;
  listNodes : (offset : nat, limit : nat) -> (DirectoryPage) query;
  getNode : (canisterId : principal) -> (opt DirectoryNode) query;
};
```

## Administrator compatibility

`administrator` implements this standard and keeps its existing methods for node registration, provisioning, the WASM release registry, social graph, and admin management. Those extra methods are outside the Open Directory Standard. The client uses them only when the active directory advertises the matching capability, and it stays on the built-in Otherland directory for Administrator admin tools.

## Client behavior

1. The built-in Otherland directory is bound to the deployed `administrator` canister ID.
2. A user can add another directory by canister ID. When it is reachable, the client calls `getDirectoryInfo()`.
3. Switching directories reloads the Network Nodes list from the selected canister.
4. If a custom directory implements only this standard, provisioning and admin management stay disabled and the client explains that in the UI.
