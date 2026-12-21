// Pure helpers for session access, node roles, bans, and friend presence.
// Kept free of actor state so Motoko tests can cover the new endpoints' logic.

import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Array "mo:core/Array";
import Text "mo:core/Text";
import Types "types";
import Compare "compare";
import Access "access";

module {
  public let MAX_BANNED_USERS : Nat = 200;
  public let MAX_MUTED_USERS : Nat = 200;
  public let MAX_MODERATORS : Nat = 50;
  public let MAX_NODE_ROLES : Nat = 200;
  public let MAX_PRESENCE_ENTRIES : Nat = 4096;
  public let PRESENCE_TTL_NS : Int = 86_400_000_000_000; // 1 day
  public let ONLINE_WINDOW_NS : Int = 180_000_000_000; // 3 minutes
  public let AWAY_WINDOW_NS : Int = 900_000_000_000; // 15 minutes

  public func roleLabel(role : Types.NodeRole) : Text {
    switch (role) {
      case (#visitor) { "visitor" };
      case (#builder) { "builder" };
      case (#moderator) { "moderator" };
    }
  };

  public func roleCanBuild(role : Types.NodeRole) : Bool {
    switch (role) {
      case (#builder) { true };
      case (#moderator) { true };
      case (#visitor) { false };
    }
  };

  public func roleCanModerate(role : Types.NodeRole) : Bool {
    switch (role) {
      case (#moderator) { true };
      case (_) { false };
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
    cardinalAllows : Bool,
  ) : Bool {
    if (caller.isAnonymous()) { return false };
    if (isBanned(banned, caller)) { return false };
    if (Access.isOwner(owner, caller)) { return true };
    if (Access.isReader(owner, allowedReaders, caller)) { return true };
    cardinalAllows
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
};
