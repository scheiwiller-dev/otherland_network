/// Friend lists, pending requests, invite tokens, and personal blocks.
/// Friend and block collections stay capped so social updates cannot grow forever.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Array "mo:core/Array";
import List "mo:core/List";
import Text "mo:core/Text";
import Time "mo:core/Time";
import Iter "mo:core/Iter";
import Nat "mo:core/Nat";
import Types "../common/types";
import Social "../common/social";
import Identity "../common/identity";
import Compare "../common/compare";
import Runtime "runtime";

module {
  public func pruneExpiredInvitations(rt : Runtime.Runtime) {
    let kept = Social.pruneExpiredInvites(rt.invitations.entries().toArray(), Time.now());
    rt.invitations := Map.fromIter<Text, Types.Invitation>(kept.values(), Text.compare);
  };

  public func lookupUsername(rt : Runtime.Runtime, name : Text) : ?Principal {
    switch (rt.usernamesByLower.get(Text.compare, Social.normalizeUsername(name))) {
      case (?stored) { rt.usernames.get(Text.compare, stored) };
      case null { null };
    }
  };

  public func usernameFor(rt : Runtime.Runtime, user : Principal) : ?Text {
    for ((name, owner) in rt.usernames.entries()) {
      if (owner == user) { return ?name };
    };
    null
  };

  public func releaseUsernames(rt : Runtime.Runtime, user : Principal) {
    let stale = List.empty<Text>();
    for ((name, owner) in rt.usernames.entries()) {
      if (owner == user) { stale.add(name) };
    };
    for (name in stale.values()) {
      rt.usernames.remove(Text.compare, name);
      rt.usernamesByLower.remove(Text.compare, Social.normalizeUsername(name));
    };
  };

  public func rememberUsername(rt : Runtime.Runtime, name : Text, user : Principal) {
    releaseUsernames(rt, user);
    rt.usernames.add(Text.compare, name, user);
    rt.usernamesByLower.add(Text.compare, Social.normalizeUsername(name), name);
  };

  public func isFriend(rt : Runtime.Runtime, userA : Principal, userB : Principal) : Bool {
    switch (rt.friendLists.get(Compare.principalCompare, userA)) {
      case (?friends) { friends.find(func(f : Principal) : Bool { f == userB }) != null };
      case null { false };
    }
  };

  func friendCount(rt : Runtime.Runtime, owner : Principal) : Nat {
    switch (rt.friendLists.get(Compare.principalCompare, owner)) {
      case (?friends) { friends.size() };
      case null { 0 };
    }
  };

  public func canAddMutualFriends(rt : Runtime.Runtime, a : Principal, b : Principal) : Bool {
    (isFriend(rt, a, b) or friendCount(rt, a) < Social.MAX_FRIENDS)
      and (isFriend(rt, b, a) or friendCount(rt, b) < Social.MAX_FRIENDS)
  };

  func addFriendOneWay(rt : Runtime.Runtime, owner : Principal, friend : Principal) {
    switch (rt.friendLists.get(Compare.principalCompare, owner)) {
      case (?friends) {
        if (friends.find<Principal>(func(f) { f == friend }) == null) {
          rt.friendLists.add(
            Compare.principalCompare,
            owner,
            Array.tabulate(friends.size() + 1, func(i : Nat) : Principal {
              if (i < friends.size()) friends[i] else friend
            }),
          );
        };
      };
      case null {
        rt.friendLists.add(Compare.principalCompare, owner, [friend]);
      };
    };
  };

  func removeFriendOneWay(rt : Runtime.Runtime, owner : Principal, friend : Principal) {
    switch (rt.friendLists.get(Compare.principalCompare, owner)) {
      case (?friends) {
        rt.friendLists.add(
          Compare.principalCompare,
          owner,
          friends.filter<Principal>(func(f : Principal) : Bool { f != friend }),
        );
      };
      case null {};
    };
  };

  public func addMutualFriends(rt : Runtime.Runtime, a : Principal, b : Principal) {
    addFriendOneWay(rt, a, b);
    addFriendOneWay(rt, b, a);
  };

  public func removeMutualFriends(rt : Runtime.Runtime, a : Principal, b : Principal) {
    removeFriendOneWay(rt, a, b);
    removeFriendOneWay(rt, b, a);
  };

  public func pendingRequestsFor(rt : Runtime.Runtime, target : Principal) : [Types.FriendRequest] {
    switch (rt.friendRequests.get(Compare.principalCompare, target)) {
      case (?requests) { requests };
      case null { [] };
    }
  };

  public func hasPendingRequest(rt : Runtime.Runtime, target : Principal, from : Principal) : Bool {
    pendingRequestsFor(rt, target).find(func(r : Types.FriendRequest) : Bool { r.from == from }) != null
  };

  public func addPendingRequest(rt : Runtime.Runtime, target : Principal, from : Principal) {
    let request : Types.FriendRequest = {
      from = from;
      to = target;
      timestamp = Time.now();
    };
    let requests = pendingRequestsFor(rt, target);
    rt.friendRequests.add(
      Compare.principalCompare,
      target,
      Array.tabulate(requests.size() + 1, func(i : Nat) : Types.FriendRequest {
        if (i < requests.size()) requests[i] else request
      }),
    );
  };

  public func removePendingRequest(rt : Runtime.Runtime, target : Principal, from : Principal) {
    switch (rt.friendRequests.get(Compare.principalCompare, target)) {
      case (?requests) {
        rt.friendRequests.add(
          Compare.principalCompare,
          target,
          requests.filter(func(r : Types.FriendRequest) : Bool { r.from != from }),
        );
      };
      case null {};
    };
  };

  public func removeRequestsBetween(rt : Runtime.Runtime, a : Principal, b : Principal) {
    removePendingRequest(rt, a, b);
    removePendingRequest(rt, b, a);
  };

  public func blockedList(rt : Runtime.Runtime, blocker : Principal) : [Principal] {
    switch (rt.userBlocks.get(Compare.principalCompare, blocker)) {
      case (?blocked) { blocked };
      case null { [] };
    }
  };

  public func isPersonallyBlocked(rt : Runtime.Runtime, blocker : Principal, other : Principal) : Bool {
    blockedList(rt, blocker).find(func(p : Principal) : Bool { p == other }) != null
  };

  public func eitherBlocked(rt : Runtime.Runtime, a : Principal, b : Principal) : Bool {
    isPersonallyBlocked(rt, a, b) or isPersonallyBlocked(rt, b, a)
  };

  public func resolveFriendIdentifier(rt : Runtime.Runtime, identifier : Text) : ?Principal {
    switch (lookupUsername(rt, identifier)) {
      case (?principal) { ?principal };
      case null { Identity.principalFromTextSafe(identifier) };
    }
  };

  public func countActiveInvites(rt : Runtime.Runtime, inviter : Principal) : Nat {
    var count : Nat = 0;
    let now = Time.now();
    for ((_, invitation) in rt.invitations.entries()) {
      if (invitation.inviter == inviter and invitation.expiration >= now) {
        count += 1;
      };
    };
    count
  };

  public func outgoingFriendRequests(rt : Runtime.Runtime, caller : Principal) : [Types.FriendRequest] {
    let buf = List.empty<Types.FriendRequest>();
    for ((_, requests) in rt.friendRequests.entries()) {
      for (request in requests.values()) {
        if (request.from == caller) { buf.add(request) };
      };
    };
    buf.toArray()
  };
};
