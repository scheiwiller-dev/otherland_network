/// Friend presence heartbeats and TreeHouse host advertisements.
/// lastSeen is pruned past a watermark so the presence map cannot grow forever.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Int "mo:core/Int";
import Time "mo:core/Time";
import Iter "mo:core/Iter";
import Array "mo:core/Array";
import Option "mo:core/Option";
import Types "../common/types";
import Presence "../common/presence";
import Compare "../common/compare";
import Runtime "runtime";
import Registry "registry";

module {
  public func persistLastSeen(rt : Runtime.Runtime) {
    let kept = Presence.prunePresence(rt.lastSeen.entries().toArray(), Time.now());
    rt.lastSeen := Map.fromIter<Principal, Int>(kept.values(), Compare.principalCompare);
    // Drop presence and TreeHouse rows whose heartbeat expired with lastSeen.
    let live = Map.empty<Principal, ()>();
    for ((principal, _) in kept.values()) {
      live.add(Compare.principalCompare, principal, ());
    };
    let staleWorlds = List.empty<Principal>();
    for ((principal, _) in rt.presenceWorlds.entries()) {
      if (live.get(Compare.principalCompare, principal) == null) { staleWorlds.add(principal) };
    };
    for (principal in staleWorlds.values()) {
      rt.presenceWorlds.remove(Compare.principalCompare, principal);
    };
    let staleHosts = List.empty<Principal>();
    for ((principal, _) in rt.treehouseHosts.entries()) {
      if (live.get(Compare.principalCompare, principal) == null) { staleHosts.add(principal) };
    };
    for (principal in staleHosts.values()) {
      rt.treehouseHosts.remove(Compare.principalCompare, principal);
    };
  };

  public func touchLastSeen(rt : Runtime.Runtime, caller : Principal) {
    rt.lastSeen.add(Compare.principalCompare, caller, Time.now());
    if (rt.lastSeen.size() > Presence.PRESENCE_PRUNE_WATERMARK) {
      persistLastSeen(rt);
    };
  };

  public func recordPresence(rt : Runtime.Runtime, caller : Principal, world : Types.PresenceWorld) {
    if (caller.isAnonymous()) { return };
    if (not Types.presenceWorldAllowed(world)) { return };
    touchLastSeen(rt, caller);
    rt.presenceWorlds.add(Compare.principalCompare, caller, world);
  };

  public func recordHeartbeat(rt : Runtime.Runtime, caller : Principal) {
    if (caller.isAnonymous()) { return };
    touchLastSeen(rt, caller);
  };

  public func recordTreehouseHost(rt : Runtime.Runtime, caller : Principal, peerId : Text, open : Bool) {
    if (caller.isAnonymous()) { return };
    let trimmed = peerId.trim(#text " \t\n\r");
    if (trimmed == "" or Text.size(trimmed) > 128) {
      rt.treehouseHosts.remove(Compare.principalCompare, caller);
      return;
    };
    rt.treehouseHosts.add(Compare.principalCompare, caller, { peerId = trimmed; open });
    touchLastSeen(rt, caller);
  };

  func visiblePresenceWorld(rt : Runtime.Runtime, viewer : Principal, friend : Principal) : ?Types.PresenceWorld {
    switch (rt.presenceWorlds.get(Compare.principalCompare, friend)) {
      case null { null };
      case (?world) {
        switch (world.kind) {
          case (#menu) { null };
          case (#treehouse) { ?world };
          case (#node) {
            let owner = switch (world.owner) {
              case (?value) { value };
              case null {
                switch (world.nodeId) {
                  case (?canisterId) {
                    var found : ?Principal = null;
                    for ((registeredOwner, registeredId) in rt.registry.entries()) {
                      if (registeredId == canisterId) { found := ?registeredOwner };
                    };
                    switch (found) {
                      case (?value) { value };
                      case null { return null };
                    }
                  };
                  case null { return null };
                }
              };
            };
            if (Presence.sharePresenceWorld(true, Registry.canAccessNode(rt, viewer, owner))) { ?world } else { null }
          };
        }
      };
    }
  };

  public func friendPresence(rt : Runtime.Runtime, caller : Principal) : [Types.FriendPresence] {
    let now = Time.now();
    let friends = switch (rt.friendLists.get(Compare.principalCompare, caller)) {
      case (?list) { list };
      case null { [] };
    };
    friends.map<Principal, Types.FriendPresence>(func(friend) {
      let seen = rt.lastSeen.get(Compare.principalCompare, friend).get(0);
      {
        friend;
        lastSeen = seen;
        status = Presence.presenceStatus(seen, now);
        world = visiblePresenceWorld(rt, caller, friend);
      }
    })
  };

  public func friendTreehouses(rt : Runtime.Runtime, caller : Principal) : [Types.FriendTreehouse] {
    let friends = switch (rt.friendLists.get(Compare.principalCompare, caller)) {
      case (?list) { list };
      case null { [] };
    };
    let rows = List.empty<Types.FriendTreehouse>();
    for (friend in friends.values()) {
      switch (rt.treehouseHosts.get(Compare.principalCompare, friend)) {
        case null {};
        case (?host) {
          if (host.open and host.peerId != "") {
            rows.add({ friend; host });
          };
        };
      };
    };
    rows.toArray()
  };
};
