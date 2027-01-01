/// Pure helpers for session access, node roles, bans, blob chunks, and friend
/// presence. Caps here keep UserNode and Administrator updates bounded.
/// Kept free of actor state so Motoko tests can cover the endpoint logic.

import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Array "mo:core/Array";
import Text "mo:core/Text";
import Blob "mo:core/Blob";
import Types "types";
import Compare "compare";
import Access "access";

module {
  public let MAX_BANNED_USERS : Nat = 200;
  public let MAX_MUTED_USERS : Nat = 200;
  public let MAX_MODERATORS : Nat = 50;
  public let MAX_ADMINS : Nat = 50;
  public let MAX_GUESTS : Nat = 200;
  public let MAX_NODE_ROLES : Nat = 200;
  public let MIN_EJECT_GRACE_NS : Int = 1_000_000_000; // 1 second (UI still offers 1–60 minutes)
  public let MAX_EJECT_GRACE_NS : Int = 3_600_000_000_000; // 60 minutes
  public let MAX_PRESENCE_ENTRIES : Nat = 4096;
  public let PRESENCE_PRUNE_WATERMARK : Nat = 256;
  public let PRESENCE_TTL_NS : Int = 86_400_000_000_000; // 1 day
  public let ONLINE_WINDOW_NS : Int = 180_000_000_000; // 3 minutes
  public let AWAY_WINDOW_NS : Int = 900_000_000_000; // 15 minutes
  public let SESSION_TTL_NS : Int = 120_000_000_000; // 2 minutes
  public let POSITION_KEEPALIVE_NS : Int = 20_000_000_000; // 20 seconds
  public let MAX_CHAT_TEXT : Nat = 500;
  public let MAX_SIGNALING_MESSAGES : Nat = 32;
  public let MAX_SIGNALING_TEXT : Nat = 2048;
  public let MAX_BLOB_CHUNK_BYTES : Nat = 2_100_000;
  public let MAX_BLOB_CHUNKS : Nat = 512;
  public let MAX_NEARBY_PLAYERS : Nat = 20;
  public let MAX_BLOB_ID : Nat = 128;
  public let MAX_SESSION_PLAYERS : Nat = 128;
  public let MAX_BLOB_BYTES : Nat = 1_075_200_000; // 2_100_000 * 512

  public func roleLabel(role : Types.NodeRole) : Text {
    switch (role) {
      case (#owner) { "owner" };
      case (#admin) { "admin" };
      case (#builder) { "builder" };
      case (#user) { "user" };
      case (#guest) { "guest" };
    }
  };

  public func roleCanBuild(role : Types.NodeRole) : Bool {
    switch (role) {
      case (#owner) { true };
      case (#admin) { true };
      case (#builder) { true };
      case (_) { false };
    }
  };

  public func roleCanModerate(role : Types.NodeRole) : Bool {
    switch (role) {
      case (#owner) { true };
      case (#admin) { true };
      case (_) { false };
    }
  };

  public func roleCanAdmin(role : Types.NodeRole) : Bool {
    roleCanModerate(role)
  };

  public func roleCanAssignAdmin(role : Types.NodeRole) : Bool {
    switch (role) {
      case (#owner) { true };
      case (_) { false };
    }
  };

  public func roleCanAssignRoles(role : Types.NodeRole) : Bool {
    roleCanModerate(role)
  };

  public func roleCanManageWorld(role : Types.NodeRole) : Bool {
    roleCanModerate(role)
  };

  public func roleCanInteract(role : Types.NodeRole) : Bool {
    switch (role) {
      case (#guest) { false };
      case (_) { true };
    }
  };

  public func roleCanChangeSettings(role : Types.NodeRole) : Bool {
    roleCanModerate(role)
  };

  public func ejectGraceAllowed(graceNs : Int) : Bool {
    graceNs >= MIN_EJECT_GRACE_NS and graceNs <= MAX_EJECT_GRACE_NS
  };

  public func worldAllowsLiveJoin(lifecycle : Types.WorldLifecycle, _now : Int) : Bool {
    switch (lifecycle.phase) {
      case (#live) { true };
      case (#editing) { false };
      case (#ejecting) { false };
    }
  };

  public func worldBlocksLiveJoin(lifecycle : Types.WorldLifecycle, now : Int) : Bool {
    not worldAllowsLiveJoin(lifecycle, now)
  };

  public func settledWorldLifecycle(lifecycle : Types.WorldLifecycle, now : Int, liveCount : Nat) : Types.WorldLifecycle {
    switch (lifecycle.phase) {
      case (#ejecting) {
        if (now >= lifecycle.ejectAt or liveCount == 0) {
          { phase = #editing; ejectAt = 0 }
        } else {
          lifecycle
        }
      };
      case (_) { lifecycle };
    }
  };

  public func isBanned(
    banned : Map.Map<Principal, ()>,
    user : Principal,
  ) : Bool {
    Option.isSome(banned.get(Compare.principalCompare, user))
  };

  public func isMuted(
    muted : Map.Map<Principal, ()>,
    user : Principal,
  ) : Bool {
    Option.isSome(muted.get(Compare.principalCompare, user))
  };

  public func isModerator(
    owner : ?Principal,
    moderators : Map.Map<Principal, ()>,
    caller : Principal,
  ) : Bool {
    if (Access.isOwner(owner, caller)) { return true };
    Option.isSome(moderators.get(Compare.principalCompare, caller))
  };

  public func canJoinSession(
    owner : ?Principal,
    banned : Map.Map<Principal, ()>,
    allowedReaders : Map.Map<Principal, ()>,
    caller : Principal,
    administratorAllows : Bool,
  ) : Bool {
    if (isBanned(banned, caller)) { return false };
    if (Access.isOwner(owner, caller)) { return true };
    if (Access.isReader(owner, allowedReaders, caller)) { return true };
    // Public nodes (administratorAllows) admit anonymous guests. Private/allowlist stay closed.
    administratorAllows
  };

  public func canReadPositions(
    owner : ?Principal,
    allowedReaders : Map.Map<Principal, ()>,
    players : Map.Map<Principal, Types.PlayerData>,
    caller : Principal,
  ) : Bool {
    if (Access.isReader(owner, allowedReaders, caller)) { return true };
    Option.isSome(players.get(Compare.principalCompare, caller))
  };

  public func canReadWorld(
    owner : ?Principal,
    allowedReaders : Map.Map<Principal, ()>,
    players : Map.Map<Principal, Types.PlayerData>,
    banned : Map.Map<Principal, ()>,
    caller : Principal,
  ) : Bool {
    if (isBanned(banned, caller)) { return false };
    canReadPositions(owner, allowedReaders, players, caller)
  };

  // Public nodes expose exit portals before join. Private nodes still require canReadWorld.
  public func canReadPortals(
    owner : ?Principal,
    allowedReaders : Map.Map<Principal, ()>,
    players : Map.Map<Principal, Types.PlayerData>,
    banned : Map.Map<Principal, ()>,
    caller : Principal,
    nodeIsPublic : Bool,
  ) : Bool {
    if (isBanned(banned, caller)) { return false };
    if (nodeIsPublic) { return true };
    canReadWorld(owner, allowedReaders, players, banned, caller)
  };

  public func livePlayerCountAt(
    entries : [(Principal, Types.PlayerData)],
    now : Int,
  ) : Nat {
    pruneStalePlayers(entries, now).size()
  };

  public func canSendChat(
    owner : ?Principal,
    allowedReaders : Map.Map<Principal, ()>,
    players : Map.Map<Principal, Types.PlayerData>,
    banned : Map.Map<Principal, ()>,
    muted : Map.Map<Principal, ()>,
    caller : Principal,
  ) : Bool {
    if (isBanned(banned, caller) or isMuted(muted, caller)) { return false };
    canReadPositions(owner, allowedReaders, players, caller)
  };

  public func sharePresenceWorld(isNode : Bool, viewerCanAccess : Bool) : Bool {
    if (isNode) { viewerCanAccess } else { true }
  };

  public func presenceStatus(lastSeen : Int, now : Int) : Types.PresenceStatus {
    if (lastSeen <= 0) { return #offline };
    let age = Int.abs(now - lastSeen);
    if (age <= ONLINE_WINDOW_NS) { #online }
    else if (age <= AWAY_WINDOW_NS) { #away }
    else { #offline }
  };

  public func prunePresence(
    entries : [(Principal, Int)],
    now : Int,
  ) : [(Principal, Int)] {
    let fresh = entries.filter(func((_, seen)) {
      now - seen <= PRESENCE_TTL_NS
    });
    if (fresh.size() <= MAX_PRESENCE_ENTRIES) { return fresh };
    let sorted = fresh.sort(func(a, b) {
      Int.compare(b.1, a.1)
    });
    Array.tabulate<(Principal, Int)>(MAX_PRESENCE_ENTRIES, func(i) { sorted[i] })
  };

  public func positionsEqual(a : Types.Position, b : Types.Position) : Bool {
    a.0 == b.0 and a.1 == b.1 and a.2 == b.2
  };

  public func shouldSkipPositionWrite(
    previous : Types.Position,
    next : Types.Position,
    lastUpdate : Int,
    now : Int,
  ) : Bool {
    positionsEqual(previous, next) and (now - lastUpdate) < POSITION_KEEPALIVE_NS
  };

  public func pruneStalePlayers(
    entries : [(Principal, Types.PlayerData)],
    now : Int,
  ) : [(Principal, Types.PlayerData)] {
    entries.filter(func((_, data)) {
      now - data.lastUpdate <= SESSION_TTL_NS
    })
  };

  public func boundSignalingMessages(
    messages : [(Principal, Text)],
  ) : [(Principal, Text)] {
    if (messages.size() <= MAX_SIGNALING_MESSAGES) { return messages };
    let drop = Nat.sub(messages.size(), MAX_SIGNALING_MESSAGES);
    Array.tabulate<(Principal, Text)>(MAX_SIGNALING_MESSAGES, func(i) {
      messages[Nat.add(drop, i)]
    })
  };

  public func chatTextAllowed(text : Text) : Bool {
    let size = Text.size(text);
    size > 0 and size <= MAX_CHAT_TEXT
  };

  public func signalingTextAllowed(text : Text) : Bool {
    let size = Text.size(text);
    size > 0 and size <= MAX_SIGNALING_TEXT
  };

  public func blobChunkAllowed(blobId : Text, chunkIndex : Nat, chunkSize : Nat) : Bool {
    Text.size(blobId) > 0
      and Text.size(blobId) <= MAX_BLOB_ID
      and chunkIndex < MAX_BLOB_CHUNKS
      and chunkSize > 0
      and chunkSize <= MAX_BLOB_CHUNK_BYTES
  };

  public func nearbyCount(requested : Nat) : Nat {
    if (requested == 0 or requested > MAX_NEARBY_PLAYERS) { MAX_NEARBY_PLAYERS } else { requested }
  };

  public func hasChunkIndex(chunks : [(Nat, Blob)], chunkIndex : Nat) : Bool {
    chunks.find<(Nat, Blob)>(func(chunk) { chunk.0 == chunkIndex }) != null
  };
};
