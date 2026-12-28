/// Live session, chat, signaling, and world-lifecycle helpers for UserNode.
/// Stale players are pruned on join/leave/position so the session map stays bounded.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Array "mo:core/Array";
import Float "mo:core/Float";
import Order "mo:core/Order";
import Iter "mo:core/Iter";
import Time "mo:core/Time";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Types "../common/types";
import Access "../common/access";
import Presence "../common/presence";
import Compare "../common/compare";
import Runtime "runtime";
import Option "mo:core/Option";

module {
  public let MAX_MESSAGES : Nat = 100;

  public func pruneStaleSessions(rt : Runtime.Runtime) {
    let kept = Presence.pruneStalePlayers(rt.players.entries().toArray(), Time.now());
    rt.players := Map.fromIter<Principal, Types.PlayerData>(kept.values(), Compare.principalCompare);
  };

  public func livePlayerCount(rt : Runtime.Runtime) : Nat {
    pruneStaleSessions(rt);
    rt.players.size()
  };

  // Query-safe: count unexpired sessions without mutating the player map.
  public func queryLivePlayerCount(rt : Runtime.Runtime) : Nat {
    Presence.livePlayerCountAt(rt.players.entries().toArray(), Time.now())
  };

  public func queryLivePlayers(rt : Runtime.Runtime) : [(Principal, Types.PlayerData)] {
    Presence.pruneStalePlayers(rt.players.entries().toArray(), Time.now())
  };

  public func settleWorldLifecycle(rt : Runtime.Runtime, lifecycle : Types.WorldLifecycle) : Types.WorldLifecycle {
    let settled = Presence.settledWorldLifecycle(lifecycle, Time.now(), livePlayerCount(rt));
    if (switch (settled.phase) { case (#editing) { true }; case (_) { false } }) {
      rt.players := Map.empty<Principal, Types.PlayerData>();
    };
    settled
  };

  public func liveJoinAllowed(rt : Runtime.Runtime, lifecycle : Types.WorldLifecycle) : (Bool, Types.WorldLifecycle) {
    let settled = settleWorldLifecycle(rt, lifecycle);
    (Presence.worldAllowsLiveJoin(settled, Time.now()), settled)
  };

  public func sessionPlayers(rt : Runtime.Runtime) : [Types.SessionPlayer] {
    let live = queryLivePlayers(rt);
    Array.tabulate<Types.SessionPlayer>(live.size(), func(i : Nat) : Types.SessionPlayer {
      let (principal, data) = live[i];
      {
        principal;
        position = data.position;
        lastUpdate = data.lastUpdate;
      }
    })
  };

  public func updatePosition(rt : Runtime.Runtime, caller : Principal, pos : Types.Position) {
    if (not Types.positionAllowed(pos)) { return };
    pruneStaleSessions(rt);
    switch (rt.players.get(Compare.principalCompare, caller)) {
      case (?player) {
        let now = Time.now();
        if (Presence.shouldSkipPositionWrite(player.position, pos, player.lastUpdate, now)) {
          return;
        };
        rt.players.add(Compare.principalCompare, caller, {
          principal = player.principal;
          position = pos;
          signalingMessages = player.signalingMessages;
          lastUpdate = now;
        });
      };
      case null {};
    };
  };

  public func playerPositions(owner : ?Principal, rt : Runtime.Runtime, caller : Principal) : [(Principal, Types.Position)] {
    if (Presence.canReadPositions(owner, rt.allowedReaders, rt.players, caller) and not Presence.isBanned(rt.bannedUsers, caller)) {
      let live = queryLivePlayers(rt);
      Array.tabulate<(Principal, Types.Position)>(live.size(), func(i : Nat) : (Principal, Types.Position) {
        let (p, d) = live[i];
        (p, d.position)
      })
    } else {
      []
    }
  };

  public func sendSignaling(rt : Runtime.Runtime, caller : Principal, to : Principal, message : Text) {
    if (not Presence.signalingTextAllowed(message)) { return };
    if (rt.players.get(Compare.principalCompare, caller) == null) { return };
    switch (rt.players.get(Compare.principalCompare, to)) {
      case (?recipient) {
        let appended = Array.tabulate(recipient.signalingMessages.size() + 1, func(i) : (Principal, Text) = if (i < recipient.signalingMessages.size()) recipient.signalingMessages[i] else (caller, message));
        rt.players.add(Compare.principalCompare, to, {
          principal = recipient.principal;
          position = recipient.position;
          signalingMessages = Presence.boundSignalingMessages(appended);
          lastUpdate = recipient.lastUpdate;
        });
      };
      case null {};
    };
  };

  public func nearbyPlayers(rt : Runtime.Runtime, caller : Principal, count : Nat) : [Principal] {
    let limit = Presence.nearbyCount(count);
    let live = queryLivePlayers(rt);
    let callerLive = live.find<(Principal, Types.PlayerData)>(func(entry) { entry.0 == caller });
    switch (callerLive) {
      case (?( _, callerData)) {
        let distances = Array.tabulate<(Principal, Float)>(live.size(), func(i : Nat) : (Principal, Float) {
          let (p, d) = live[i];
          if (p == caller) {
            (p, 0.0)
          } else {
            let dx = d.position.0 - callerData.position.0;
            let dy = d.position.1 - callerData.position.1;
            let dz = d.position.2 - callerData.position.2;
            (p, Float.sqrt(dx * dx + dy * dy + dz * dz))
          }
        });
        let sorted = distances.sort(func (a : (Principal, Float), b : (Principal, Float)) : Order.Order {
          Float.compare(a.1, b.1)
        });
        let topN = Array.tabulate(Nat.min(limit + 1, sorted.size()), func(i) = sorted[i]);
        topN.filterMap(func ((p, _) : (Principal, Float)) : ?Principal {
          if (p == caller) { null } else { ?p }
        })
      };
      case null { [] };
    }
  };

  public func appendChat(messages : [Types.Message], caller : Principal, text : Text) : [Types.Message] {
    let stamped : Types.Message = {
      sender = caller.toText();
      text;
      timestamp = Time.now();
    };
    var next = Array.tabulate(messages.size() + 1, func(i : Nat) : Types.Message { if (i == 0) stamped else messages[i - 1] });
    if (next.size() > MAX_MESSAGES) {
      next := Array.tabulate(Nat.min(MAX_MESSAGES, next.size()), func(i : Nat) : Types.Message { next[i] });
    };
    next
  };

  public func canSendChat(owner : ?Principal, rt : Runtime.Runtime, caller : Principal) : Bool {
    (not Access.isGuest(rt.guests, caller))
      and Presence.canSendChat(owner, rt.allowedReaders, rt.players, rt.bannedUsers, rt.mutedUsers, caller)
  };
};
