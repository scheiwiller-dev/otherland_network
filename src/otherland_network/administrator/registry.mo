/// Node registry, directory queries, allow-lists, access modes, titles, and roles.
/// Open Directory Standard queries stay on this map and never hop to user nodes.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Array "mo:core/Array";
import List "mo:core/List";
import Text "mo:core/Text";
import Option "mo:core/Option";
import Nat "mo:core/Nat";
import Iter "mo:core/Iter";
import Types "../common/types";
import Social "../common/social";
import Presence "../common/presence";
import Identity "../common/identity";
import OpenDirectory "../common/openDirectory";
import Compare "../common/compare";
import Paging "../common/paging";
import Runtime "runtime";
import Friends "friends";

module {
  public func accessModeFor(rt : Runtime.Runtime, owner : Principal) : Types.NodeAccessMode {
    switch (rt.nodeAccessModes.get(Compare.principalCompare, owner)) {
      case (?mode) { mode };
      case null {
        Social.accessModeFromPublic(rt.nodeVisibility.get(Compare.principalCompare, owner).get(false))
      };
    }
  };

  public func setAccessMode(rt : Runtime.Runtime, owner : Principal, mode : Types.NodeAccessMode) {
    rt.nodeAccessModes.add(Compare.principalCompare, owner, mode);
    rt.nodeVisibility.add(Compare.principalCompare, owner, Social.isPublicMode(mode));
  };

  public func isOnAllowlist(rt : Runtime.Runtime, owner : Principal, user : Principal) : Bool {
    switch (rt.accessControl.get(Compare.principalCompare, owner)) {
      case (?allowedMap) { Option.isSome(allowedMap.get(Compare.principalCompare, user)) };
      case null { false };
    }
  };

  public func allowlistSize(rt : Runtime.Runtime, owner : Principal) : Nat {
    switch (rt.accessControl.get(Compare.principalCompare, owner)) {
      case (?allowedMap) { allowedMap.size() };
      case null { 0 };
    }
  };

  public func canAccessNode(rt : Runtime.Runtime, caller : Principal, owner : Principal) : Bool {
    if (caller == owner) { return true };
    switch (accessModeFor(rt, owner)) {
      case (#public_) { true };
      case (#friends) {
        Friends.isFriend(rt, owner, caller) or isOnAllowlist(rt, owner, caller)
      };
      case (#allowlist) {
        isOnAllowlist(rt, owner, caller)
      };
    }
  };

  public func rolesFor(rt : Runtime.Runtime, owner : Principal) : Map.Map<Principal, Types.NodeRole> {
    switch (rt.nodeRoles.get(Compare.principalCompare, owner)) {
      case (?roleMap) { roleMap };
      case null {
        let created = Map.empty<Principal, Types.NodeRole>();
        rt.nodeRoles.add(Compare.principalCompare, owner, created);
        created
      };
    }
  };

  public func roleFor(rt : Runtime.Runtime, owner : Principal, user : Principal) : Types.NodeRole {
    if (user.isAnonymous()) { return #guest };
    if (user == owner) { return #owner };
    switch (rt.nodeRoles.get(Compare.principalCompare, owner)) {
      case (?roleMap) {
        switch (roleMap.get(Compare.principalCompare, user)) {
          case (?role) { Types.migrateNodeRole(Types.storeNodeRole(role)) };
          case null { #user };
        }
      };
      case null { #user };
    }
  };

  public func nodeIdFor(rt : Runtime.Runtime, owner : Principal) : ?Principal {
    rt.registry.get(Compare.principalCompare, owner)
  };

  public func canManageNode(rt : Runtime.Runtime, owner : Principal, caller : Principal) : Bool {
    Presence.roleCanManageWorld(roleFor(rt, owner, caller))
  };

  public func grantAllowlist(rt : Runtime.Runtime, owner : Principal, user : Principal) : Bool {
    if (isOnAllowlist(rt, owner, user)) { return true };
    if (allowlistSize(rt, owner) >= Social.MAX_ALLOWLIST) { return false };
    switch (rt.accessControl.get(Compare.principalCompare, owner)) {
      case (?allowedMap) {
        allowedMap.add(Compare.principalCompare, user, ());
        true
      };
      case null {
        let newMap = Map.empty<Principal, ()>();
        newMap.add(Compare.principalCompare, user, ());
        rt.accessControl.add(Compare.principalCompare, owner, newMap);
        true
      };
    }
  };

  public func accessRequestsFor(rt : Runtime.Runtime, owner : Principal) : [Types.NodeAccessRequest] {
    switch (rt.nodeAccessRequests.get(Compare.principalCompare, owner)) {
      case (?requests) { requests };
      case null { [] };
    }
  };

  public func countOutgoingAccessRequests(rt : Runtime.Runtime, from : Principal) : Nat {
    var count : Nat = 0;
    for ((_, requests) in rt.nodeAccessRequests.entries()) {
      for (request in requests.values()) {
        if (request.from == from) { count += 1 };
      };
    };
    count
  };

  public func ownerForPrincipal(rt : Runtime.Runtime, principal : Principal) : ?Principal {
    if (Option.isSome(rt.registry.get(Compare.principalCompare, principal))) {
      return ?principal;
    };
    for ((owner, canisterId) in rt.registry.entries()) {
      if (canisterId == principal) { return ?owner };
    };
    null
  };

  public func ownerForUsername(rt : Runtime.Runtime, name : Text) : ?Principal {
    switch (Friends.lookupUsername(rt, name)) {
      case (?owner) {
        if (Option.isSome(rt.registry.get(Compare.principalCompare, owner))) { ?owner } else { null }
      };
      case null { null };
    }
  };

  public func resolveNodeOwnerIdentifier(rt : Runtime.Runtime, identifier : Text) : ?Principal {
    switch (ownerForUsername(rt, identifier)) {
      case (?owner) { ?owner };
      case null {
        switch (Identity.principalFromTextSafe(identifier)) {
          case (?principal) { ownerForPrincipal(rt, principal) };
          case null { null };
        };
      };
    }
  };

  public func directoryNodeFor(rt : Runtime.Runtime, owner : Principal, canisterId : Principal) : OpenDirectory.DirectoryNode {
    let username = switch (Friends.usernameFor(rt, owner)) {
      case (?name) { name };
      case null { owner.toText() };
    };
    {
      canisterId;
      owner;
      isPublic = Social.isPublicMode(accessModeFor(rt, owner));
      username;
      title = rt.nodeTitles.get(Compare.principalCompare, owner);
    }
  };

  public func listVisibleNodes(rt : Runtime.Runtime, caller : Principal) : [OpenDirectory.DirectoryNode] {
    let buf = List.empty<OpenDirectory.DirectoryNode>();
    for ((owner, canisterId) in rt.registry.entries()) {
      if (canAccessNode(rt, caller, owner)) {
        buf.add(directoryNodeFor(rt, owner, canisterId));
      }
    };
    buf.toArray()
  };

  public func listVisibleNodesPage(
    rt : Runtime.Runtime,
    caller : Principal,
    offset : Nat,
    limit : Nat,
  ) : Types.DirectoryPage<OpenDirectory.DirectoryNode> {
    Paging.page(listVisibleNodes(rt, caller), offset, limit)
  };

  public func findVisibleNode(rt : Runtime.Runtime, caller : Principal, canisterId : Principal) : ?OpenDirectory.DirectoryNode {
    for ((owner, registeredId) in rt.registry.entries()) {
      if (registeredId == canisterId and canAccessNode(rt, caller, owner)) {
        return ?directoryNodeFor(rt, owner, registeredId);
      }
    };
    null
  };

  public func accessibleCanisters(rt : Runtime.Runtime, caller : Principal) : [(Principal, Principal, Bool)] {
    let buf = List.empty<(Principal, Principal, Bool)>();
    for ((owner, canisterId) in rt.registry.entries()) {
      let isPublic = Social.isPublicMode(accessModeFor(rt, owner));
      if (canAccessNode(rt, caller, owner)) {
        buf.add((canisterId, owner, isPublic));
      }
    };
    buf.toArray()
  };

  public func accessibleCanistersPage(
    rt : Runtime.Runtime,
    caller : Principal,
    offset : Nat,
    limit : Nat,
  ) : Types.DirectoryPage<(Principal, Principal, Bool)> {
    Paging.page(accessibleCanisters(rt, caller), offset, limit)
  };

  public func autoUpgradeFor(rt : Runtime.Runtime, owner : Principal) : Bool {
    rt.autoUpgrade.get(Compare.principalCompare, owner).get(false)
  };

  public func setAutoUpgrade(rt : Runtime.Runtime, owner : Principal, enabled : Bool) {
    if (enabled) {
      rt.autoUpgrade.add(Compare.principalCompare, owner, true);
    } else {
      rt.autoUpgrade.remove(Compare.principalCompare, owner);
    };
  };

  public func canisterDetailsFor(rt : Runtime.Runtime, owner : Principal, canisterId : Principal) : Types.CanisterDetails {
    let username = switch (Friends.usernameFor(rt, owner)) {
      case (?name) { name };
      case null { owner.toText() };
    };
    {
      canisterId;
      owner;
      username;
      isPublic = Social.isPublicMode(accessModeFor(rt, owner));
      cycles = null;
      title = rt.nodeTitles.get(Compare.principalCompare, owner);
      autoUpgrade = autoUpgradeFor(rt, owner);
    }
  };

  public func accessibleCanisterDetails(rt : Runtime.Runtime, caller : Principal) : [Types.CanisterDetails] {
    let buf = List.empty<Types.CanisterDetails>();
    for ((owner, canisterId) in rt.registry.entries()) {
      if (canAccessNode(rt, caller, owner)) {
        buf.add(canisterDetailsFor(rt, owner, canisterId));
      }
    };
    buf.toArray()
  };

  public func accessibleCanisterDetailsPage(
    rt : Runtime.Runtime,
    caller : Principal,
    offset : Nat,
    limit : Nat,
  ) : Types.DirectoryPage<Types.CanisterDetails> {
    Paging.page(accessibleCanisterDetails(rt, caller), offset, limit)
  };

  public func optedInUpgradeTargets(rt : Runtime.Runtime) : [(Principal, Principal)] {
    pendingUpgradeTargets(rt, "")
  };

  public func nodeWasmHashFor(rt : Runtime.Runtime, owner : Principal) : Text {
    rt.nodeWasmHash.get(Compare.principalCompare, owner).get("")
  };

  public func markNodeWasmHash(rt : Runtime.Runtime, owner : Principal, wasmHash : Text) {
    if (wasmHash == "") { return };
    rt.nodeWasmHash.add(Compare.principalCompare, owner, wasmHash);
  };

  /// Opted-in nodes whose last successful upgrade is not `wasmHash`.
  /// An empty hash keeps the previous "all opted-in" listing for callers that
  /// have not published a fingerprint yet.
  public func pendingUpgradeTargets(rt : Runtime.Runtime, wasmHash : Text) : [(Principal, Principal)] {
    let buf = List.empty<(Principal, Principal)>();
    for ((owner, canisterId) in rt.registry.entries()) {
      if (autoUpgradeFor(rt, owner) and (wasmHash == "" or nodeWasmHashFor(rt, owner) != wasmHash)) {
        buf.add((owner, canisterId));
      }
    };
    buf.toArray()
  };

  public func allowedUsersFor(rt : Runtime.Runtime, owner : Principal) : [Principal] {
    switch (rt.accessControl.get(Compare.principalCompare, owner)) {
      case (?allowedMap) { allowedMap.keys().toArray() };
      case null { [] };
    }
  };

  public func nodeRolesForOwner(rt : Runtime.Runtime, owner : Principal) : [(Principal, Types.NodeRole)] {
    switch (rt.nodeRoles.get(Compare.principalCompare, owner)) {
      case (?roleMap) { roleMap.entries().toArray() };
      case null { [] };
    }
  };

  public func appendAccessRequest(rt : Runtime.Runtime, owner : Principal, request : Types.NodeAccessRequest) {
    let existing = accessRequestsFor(rt, owner);
    rt.nodeAccessRequests.add(
      Compare.principalCompare,
      owner,
      Array.tabulate(existing.size() + 1, func(i : Nat) : Types.NodeAccessRequest {
        if (i < existing.size()) existing[i] else request
      }),
    );
  };

  public func dropAccessRequest(rt : Runtime.Runtime, owner : Principal, from : Principal) {
    rt.nodeAccessRequests.add(
      Compare.principalCompare,
      owner,
      accessRequestsFor(rt, owner).filter(func(r : Types.NodeAccessRequest) : Bool { r.from != from }),
    );
  };
};
