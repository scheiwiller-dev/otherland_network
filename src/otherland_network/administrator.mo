import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Cycles "mo:core/Cycles";
import _Error "mo:core/Error";
import Blob "mo:core/Blob";
import Option "mo:core/Option";
import Result "mo:core/Result";
import Iter "mo:core/Iter";
import List "mo:core/List";
import Array "mo:core/Array";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Nat8 "mo:core/Nat8";
import Nat32 "mo:core/Nat32";
import Int "mo:core/Int";
import Time "mo:core/Time";
import Debug "mo:core/Debug";
import Random "mo:core/Random";
import Timer "mo:core/Timer";

import Types "types";
import Compare "compare";
import IcManagement "ic_management";
import Social "social";
import Presence "presence";
import OpenDirectory "openDirectory";
import Identity "identity";

actor Administrator {

  // Types
  type Position       = Types.Position;
  type Size           = Types.Size;
  type Scale          = Types.Scale;
  type KhetMetadata   = Types.KhetMetadata;
  type PlayerData     = Types.PlayerData;
  type Message        = Types.Message;
  type NodeStatus     = Types.NodeStatus;
  type Invitation      = Types.Invitation;
  type FriendRequest   = Types.FriendRequest;
  type AuditLogEntry   = Types.AuditLogEntry;
  type CanisterDetails = Types.CanisterDetails;
  type NodeAccessMode  = Types.NodeAccessMode;
  type NodeAccessRequest = Types.NodeAccessRequest;
  type NodeRole        = Types.NodeRole;
  type StoredNodeRole  = Types.StoredNodeRole;
  type FriendPresence  = Types.FriendPresence;
  type DirectoryInfo   = OpenDirectory.DirectoryInfo;
  type DirectoryNode   = OpenDirectory.DirectoryNode;

  transient let principalCompare = Compare.principalCompare;

  func migratedRoleMap(roles : [(Principal, StoredNodeRole)]) : Map.Map<Principal, NodeRole> {
    let mapped = Map.empty<Principal, NodeRole>();
    for ((user, stored) in roles.values()) {
      let role = Types.migrateNodeRole(stored);
      switch (role) {
        case (#user) {};
        case (#owner) {};
        case (_) { mapped.add(principalCompare, user, role) };
      };
    };
    mapped
  };

  // Stable variables for raw data
  // Placeholder until the first Internet Identity claims admin with the setup token.
  var _adminPrincipal : Principal = Principal.fromText("2vxsx-fae");
  var _adminIsSet : Bool = false;
  var _setupToken : ?Text = null;
  var registryEntries : [(Principal, Principal)] = [];
  var wasmModule : ?Blob = null;
  var isWasmReady : Bool = false;
  var accessControlEntries : [(Principal, [(Principal, ())])] = [];
  var friendListsEntries : [(Principal, [Principal])] = [];
  var friendRequestsEntries : [(Principal, [FriendRequest])] = [];
  var invitationsEntries : [(Text, Invitation)] = [];
  var invitationCounter : Nat = 0;
  var nodeVisibilityEntries : [(Principal, Bool)] = [];
  var blockedUsersEntries : [(Principal, ())] = [];
  var auditLogEntries : [Types.AuditLogEntry] = [];
  var usernameEntries : [(Text, Principal)] = [];
  var nodeTitleEntries : [(Principal, Text)] = [];
  // New stable fields default empty so existing canister state upgrades cleanly.
  var userBlocksEntries : [(Principal, [Principal])] = [];
  var nodeAccessModeEntries : [(Principal, NodeAccessMode)] = [];
  var nodeAccessRequestsEntries : [(Principal, [NodeAccessRequest])] = [];
  var nodeRolesEntries : [(Principal, [(Principal, StoredNodeRole)])] = [];
  var lastSeenEntries : [(Principal, Int)] = [];
  var presenceWorldEntries : [(Principal, Types.PresenceWorld)] = [];
  var treehouseHostEntries : [(Principal, Types.TreehouseHost)] = [];

  // In-memory HashMaps reconstructed from stable data
  transient var registry = Map.fromIter<Principal, Principal>(
    registryEntries.values(),
    principalCompare
  );
  transient var accessControl = Map.fromIter<Principal, Map.Map<Principal, ()>>(
    accessControlEntries.values().map<(Principal, [(Principal, ())]), (Principal, Map.Map<Principal, ()>)>(
      func((user, allowedList)) {
        (user, Map.fromIter<Principal, ()>(allowedList.values(), principalCompare))
      }
    ),
    principalCompare
  );
  transient var friendLists = Map.fromIter<Principal, [Principal]>(
    friendListsEntries.values(),
    principalCompare
  );
  transient var friendRequests = Map.fromIter<Principal, [FriendRequest]>(
    friendRequestsEntries.values(),
    principalCompare
  );
  transient var invitations = Map.fromIter<Text, Invitation>(
      invitationsEntries.values(),
      Text.compare
  );
  transient var nodeVisibility = Map.fromIter<Principal, Bool>(
    nodeVisibilityEntries.values(),
    principalCompare
  );
  transient var blockedUsers = Map.fromIter<Principal, ()>(
    blockedUsersEntries.values(), principalCompare
  );
  transient var auditLog : [Types.AuditLogEntry] = [];
  transient var usernames = Map.fromIter<Text, Principal>(
    usernameEntries.values(), Text.compare
  );
  transient var nodeTitles = Map.fromIter<Principal, Text>(
    nodeTitleEntries.values(), principalCompare
  );
  transient var userBlocks = Map.fromIter<Principal, [Principal]>(
    userBlocksEntries.values(),
    principalCompare
  );
  transient var nodeAccessModes = Map.fromIter<Principal, NodeAccessMode>(
    nodeAccessModeEntries.values(),
    principalCompare
  );
  transient var nodeAccessRequests = Map.fromIter<Principal, [NodeAccessRequest]>(
    nodeAccessRequestsEntries.values(),
    principalCompare
  );
  transient var nodeRoles = Map.fromIter<Principal, Map.Map<Principal, NodeRole>>(
    nodeRolesEntries.values().map<(Principal, [(Principal, StoredNodeRole)]), (Principal, Map.Map<Principal, NodeRole>)>(
      func((owner, roles)) {
        (owner, migratedRoleMap(roles))
      }
    ),
    principalCompare
  );
  transient var lastSeen = Map.fromIter<Principal, Int>(
    lastSeenEntries.values(),
    principalCompare
  );
  transient var presenceWorlds = Map.fromIter<Principal, Types.PresenceWorld>(
    presenceWorldEntries.values(),
    principalCompare
  );
  transient var treehouseHosts = Map.fromIter<Principal, Types.TreehouseHost>(
    treehouseHostEntries.values(),
    principalCompare
  );
  
  // Upgrade hooks to save and restore HashMap data
  system func preupgrade() {
    registryEntries := registry.entries().toArray();
    accessControlEntries := Iter.toArray(
      accessControl.entries().map<(Principal, Map.Map<Principal, ()>), (Principal, [(Principal, ())])>(
        func((user, allowedMap)) {
          (user, allowedMap.entries().toArray())
        }
      )
    );
    friendListsEntries := friendLists.entries().toArray();
    friendRequestsEntries := friendRequests.entries().toArray();
    invitationsEntries := invitations.entries().toArray();
    nodeVisibilityEntries := nodeVisibility.entries().toArray();
    blockedUsersEntries := Iter.toArray(
      blockedUsers.keys().map<Principal, (Principal, ())>(func(p : Principal) : (Principal, ()) {
        (p, ())
      })
    );
    auditLogEntries := auditLog;
    usernameEntries := usernames.entries().toArray();
    nodeTitleEntries := nodeTitles.entries().toArray();
    userBlocksEntries := userBlocks.entries().toArray();
    nodeAccessModeEntries := nodeAccessModes.entries().toArray();
    nodeAccessRequestsEntries := nodeAccessRequests.entries().toArray();
    nodeRolesEntries := Iter.toArray(
      nodeRoles.entries().map<(Principal, Map.Map<Principal, NodeRole>), (Principal, [(Principal, StoredNodeRole)])>(
        func((owner, roleMap)) {
          (owner, Iter.toArray(
            roleMap.entries().map<(Principal, NodeRole), (Principal, StoredNodeRole)>(
              func((user, role)) { (user, Types.storeNodeRole(role)) }
            )
          ))
        }
      )
    );
    lastSeenEntries := lastSeen.entries().toArray();
    presenceWorldEntries := presenceWorlds.entries().toArray();
    treehouseHostEntries := treehouseHosts.entries().toArray();
  };

  system func postupgrade() {
    registry := Map.fromIter<Principal, Principal>(
      registryEntries.values(),
      principalCompare
    );
    accessControl := Map.fromIter<Principal, Map.Map<Principal, ()>>(
      accessControlEntries.values().map<(Principal, [(Principal, ())]), (Principal, Map.Map<Principal, ()>)>(
        func((user, allowedList)) {
          (user, Map.fromIter<Principal, ()>(allowedList.values(), principalCompare))
        }
      ),
      principalCompare
    );
    friendLists := Map.fromIter<Principal, [Principal]>(
      friendListsEntries.values(),
      principalCompare
    );
    friendRequests := Map.fromIter<Principal, [FriendRequest]>(
      friendRequestsEntries.values(),
      principalCompare
    );
    invitations := Map.fromIter<Text, Invitation>(
        invitationsEntries.values(),
        Text.compare
    );
    nodeVisibility := Map.fromIter<Principal, Bool>(
      nodeVisibilityEntries.values(),
      principalCompare
    );
    blockedUsers := Map.fromIter<Principal, ()>(
      blockedUsersEntries.values(),
      principalCompare
    );
    auditLog := auditLogEntries;
    usernames := Map.fromIter<Text, Principal>(
      usernameEntries.values(),
      Text.compare
    );
    nodeTitles := Map.fromIter<Principal, Text>(
      nodeTitleEntries.values(),
      principalCompare
    );
    userBlocks := Map.fromIter<Principal, [Principal]>(
      userBlocksEntries.values(),
      principalCompare
    );
    nodeAccessModes := Map.fromIter<Principal, NodeAccessMode>(
      nodeAccessModeEntries.values(),
      principalCompare
    );
    nodeAccessRequests := Map.fromIter<Principal, [NodeAccessRequest]>(
      nodeAccessRequestsEntries.values(),
      principalCompare
    );
    nodeRoles := Map.fromIter<Principal, Map.Map<Principal, NodeRole>>(
      nodeRolesEntries.values().map<(Principal, [(Principal, StoredNodeRole)]), (Principal, Map.Map<Principal, NodeRole>)>(
        func((owner, roles)) {
          (owner, migratedRoleMap(roles))
        }
      ),
      principalCompare
    );
    lastSeen := Map.fromIter<Principal, Int>(
      lastSeenEntries.values(),
      principalCompare
    );
    presenceWorlds := Map.fromIter<Principal, Types.PresenceWorld>(
      presenceWorldEntries.values(),
      principalCompare
    );
    treehouseHosts := Map.fromIter<Principal, Types.TreehouseHost>(
      treehouseHostEntries.values(),
      principalCompare
    );
  };

  func isAdmin(caller : Principal) : Bool {
    _adminIsSet and caller == _adminPrincipal
  };

  func signedIn(caller : Principal) : Bool {
    not caller.isAnonymous()
  };

  func pruneExpiredInvitations() {
    let kept = Social.pruneExpiredInvites(invitations.entries().toArray(), Time.now());
    invitations := Map.fromIter<Text, Invitation>(kept.values(), Text.compare);
  };

  func blobToHex(bytes : Blob) : Text {
    let alphabet : [Text] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];
    var hex = "";
    for (byte in bytes.values()) {
      let n = byte.toNat32().toNat();
      hex #= alphabet[n / 16];
      hex #= alphabet[n % 16];
    };
    hex
  };

  func lookupUsername(name : Text) : ?Principal {
    let needle = Social.normalizeUsername(name);
    for ((stored, principal) in usernames.entries()) {
      if (Social.normalizeUsername(stored) == needle) {
        return ?principal;
      };
    };
    null
  };

  func usernameFor(user : Principal) : ?Text {
    for ((name, owner) in usernames.entries()) {
      if (owner == user) { return ?name };
    };
    null
  };

  func releaseUsernames(user : Principal) {
    let stale = List.empty<Text>();
    for ((name, owner) in usernames.entries()) {
      if (owner == user) { stale.add(name) };
    };
    for (name in stale.values()) {
      usernames.remove(Text.compare, name);
    };
  };

  func isFriend(userA : Principal, userB : Principal) : Bool {
    switch (friendLists.get(principalCompare, userA)) {
      case (?friends) { friends.find(func(f : Principal) : Bool { f == userB }) != null };
      case null { false };
    }
  };

  func addFriendOneWay(owner : Principal, friend : Principal) {
    switch (friendLists.get(principalCompare, owner)) {
      case (?friends) {
        if (friends.find<Principal>(func(f) { f == friend }) == null) {
          friendLists.add(
            principalCompare,
            owner,
            Array.tabulate(friends.size() + 1, func(i : Nat) : Principal {
              if (i < friends.size()) friends[i] else friend
            }),
          );
        };
      };
      case null {
        friendLists.add(principalCompare, owner, [friend]);
      };
    };
  };

  func removeFriendOneWay(owner : Principal, friend : Principal) {
    switch (friendLists.get(principalCompare, owner)) {
      case (?friends) {
        friendLists.add(
          principalCompare,
          owner,
          friends.filter<Principal>(func(f : Principal) : Bool { f != friend }),
        );
      };
      case null {};
    };
  };

  func addMutualFriends(a : Principal, b : Principal) {
    addFriendOneWay(a, b);
    addFriendOneWay(b, a);
  };

  func removeMutualFriends(a : Principal, b : Principal) {
    removeFriendOneWay(a, b);
    removeFriendOneWay(b, a);
  };

  func pendingRequestsFor(target : Principal) : [FriendRequest] {
    switch (friendRequests.get(principalCompare, target)) {
      case (?requests) { requests };
      case null { [] };
    }
  };

  func hasPendingRequest(target : Principal, from : Principal) : Bool {
    pendingRequestsFor(target).find(func(r : FriendRequest) : Bool { r.from == from }) != null
  };

  func addPendingRequest(target : Principal, from : Principal) {
    let request : FriendRequest = {
      from = from;
      to = target;
      timestamp = Time.now();
    };
    let requests = pendingRequestsFor(target);
    friendRequests.add(
      principalCompare,
      target,
      Array.tabulate(requests.size() + 1, func(i : Nat) : FriendRequest {
        if (i < requests.size()) requests[i] else request
      }),
    );
  };

  func removePendingRequest(target : Principal, from : Principal) {
    switch (friendRequests.get(principalCompare, target)) {
      case (?requests) {
        friendRequests.add(
          principalCompare,
          target,
          requests.filter(func(r : FriendRequest) : Bool { r.from != from }),
        );
      };
      case null {};
    };
  };

  func removeRequestsBetween(a : Principal, b : Principal) {
    removePendingRequest(a, b);
    removePendingRequest(b, a);
  };

  func blockedList(blocker : Principal) : [Principal] {
    switch (userBlocks.get(principalCompare, blocker)) {
      case (?blocked) { blocked };
      case null { [] };
    }
  };

  func isPersonallyBlocked(blocker : Principal, other : Principal) : Bool {
    blockedList(blocker).find(func(p : Principal) : Bool { p == other }) != null
  };

  func eitherBlocked(a : Principal, b : Principal) : Bool {
    isPersonallyBlocked(a, b) or isPersonallyBlocked(b, a)
  };

  func accessModeFor(owner : Principal) : NodeAccessMode {
    switch (nodeAccessModes.get(principalCompare, owner)) {
      case (?mode) { mode };
      case null {
        Social.accessModeFromPublic(nodeVisibility.get(principalCompare, owner).get(false))
      };
    }
  };

  func setAccessMode(owner : Principal, mode : NodeAccessMode) {
    nodeAccessModes.add(principalCompare, owner, mode);
    nodeVisibility.add(principalCompare, owner, Social.isPublicMode(mode));
  };

  func isOnAllowlist(owner : Principal, user : Principal) : Bool {
    switch (accessControl.get(principalCompare, owner)) {
      case (?allowedMap) { Option.isSome(allowedMap.get(user)) };
      case null { false };
    }
  };

  func canAccessNode(caller : Principal, owner : Principal) : Bool {
    if (caller == owner) { return true };
    switch (accessModeFor(owner)) {
      case (#public_) { true };
      case (#friends) {
        isFriend(owner, caller) or isOnAllowlist(owner, caller)
      };
      case (#allowlist) {
        isOnAllowlist(owner, caller)
      };
    }
  };

  func rolesFor(owner : Principal) : Map.Map<Principal, NodeRole> {
    switch (nodeRoles.get(principalCompare, owner)) {
      case (?roleMap) { roleMap };
      case null {
        let created = Map.empty<Principal, NodeRole>();
        nodeRoles.add(principalCompare, owner, created);
        created
      };
    }
  };

  func roleFor(owner : Principal, user : Principal) : NodeRole {
    if (user.isAnonymous()) { return #guest };
    if (user == owner) { return #owner };
    switch (nodeRoles.get(principalCompare, owner)) {
      case (?roleMap) {
        switch (roleMap.get(principalCompare, user)) {
          case (?role) { Types.migrateNodeRole(Types.storeNodeRole(role)) };
          case null { #user };
        }
      };
      case null { #user };
    }
  };

  func callerRoleOn(owner : Principal, caller : Principal) : NodeRole {
    roleFor(owner, caller)
  };

  func nodeIdFor(owner : Principal) : ?Principal {
    registry.get(principalCompare, owner)
  };

  func canManageNode(owner : Principal, caller : Principal) : Bool {
    Presence.roleCanManageWorld(callerRoleOn(owner, caller))
  };

  func persistLastSeen() {
    lastSeenEntries := Presence.prunePresence(lastSeen.entries().toArray(), Time.now());
    lastSeen := Map.fromIter<Principal, Int>(lastSeenEntries.values(), principalCompare);
  };

  func grantAllowlist(owner : Principal, user : Principal) {
    switch (accessControl.get(principalCompare, owner)) {
      case (?allowedMap) {
        allowedMap.add(principalCompare, user, ());
      };
      case null {
        let newMap = Map.empty<Principal, ()>();
        newMap.add(principalCompare, user, ());
        accessControl.add(principalCompare, owner, newMap);
      };
    };
  };

  func accessRequestsFor(owner : Principal) : [NodeAccessRequest] {
    switch (nodeAccessRequests.get(principalCompare, owner)) {
      case (?requests) { requests };
      case null { [] };
    }
  };

  func countOutgoingAccessRequests(from : Principal) : Nat {
    var count : Nat = 0;
    for ((_, requests) in nodeAccessRequests.entries()) {
      for (request in requests.values()) {
        if (request.from == from) { count += 1 };
      };
    };
    count
  };

  func countActiveInvites(inviter : Principal) : Nat {
    var count : Nat = 0;
    let now = Time.now();
    for ((_, invitation) in invitations.entries()) {
      if (invitation.inviter == inviter and invitation.expiration >= now) {
        count += 1;
      };
    };
    count
  };

  func ownerForPrincipal(principal : Principal) : ?Principal {
    if (Option.isSome(registry.get(principalCompare, principal))) {
      return ?principal;
    };
    for ((owner, canisterId) in registry.entries()) {
      if (canisterId == principal) { return ?owner };
    };
    null
  };

  func ownerForUsername(name : Text) : ?Principal {
    switch (lookupUsername(name)) {
      case (?owner) {
        if (Option.isSome(registry.get(principalCompare, owner))) { ?owner } else { null }
      };
      case null { null };
    }
  };

  func resolveFriendIdentifier(identifier : Text) : ?Principal {
    switch (lookupUsername(identifier)) {
      case (?principal) { ?principal };
      case null { Identity.principalFromTextSafe(identifier) };
    }
  };

  func resolveNodeOwnerIdentifier(identifier : Text) : ?Principal {
    switch (ownerForUsername(identifier)) {
      case (?owner) { ?owner };
      case null {
        switch (Identity.principalFromTextSafe(identifier)) {
          case (?principal) { ownerForPrincipal(principal) };
          case null { null };
        };
      };
    }
  };

  // One token, printed to the controller-only canister log. Claiming it clears it.
  func publishSetupToken() : async () {
    if (_adminIsSet or Option.isSome(_setupToken)) return;
    let entropy = await Random.blob();
    if (_adminIsSet or Option.isSome(_setupToken)) return;
    let token = blobToHex(entropy);
    _setupToken := ?token;
    Debug.print("Administrator one-time admin setup token: " # token);
  };

  ignore Timer.setTimer<system>(#seconds 0, publishSetupToken);

  public query func isAdminConfigured() : async Bool {
    _adminIsSet
  };

  public query({ caller }) func callerIsAdmin() : async Bool {
    isAdmin(caller)
  };

  public query({ caller }) func getCyclesBalance() : async ?Nat {
    if (not isAdmin(caller)) return null;
    ?Cycles.balance()
  };

  public shared({ caller }) func claimAdmin(token : Text) : async Result.Result<(), Text> {
    if (caller == Principal.fromText("2vxsx-fae")) {
      return #err("Log in with Internet Identity before claiming admin");
    };
    if (_adminIsSet) {
      return #err("Admin has already been claimed");
    };
    switch (_setupToken) {
      case null {
        #err("Setup token is not ready yet. Read `icp canister logs administrator` and try again.")
      };
      case (?expected) {
        if (token != expected) {
          return #err("Invalid setup token");
        };
        _adminPrincipal := caller;
        _adminIsSet := true;
        _setupToken := null;
        _logAudit(caller, "claimAdmin", "Initial admin claimed");
        #ok(())
      };
    };
  };

  // NEW: Admin functions
  public shared({ caller }) func setAdmin(newAdmin: Principal) : async () {
    if (not isAdmin(caller)) return;
    _adminPrincipal := newAdmin;
    _logAudit(caller, "setAdmin", "New admin set");
  };

  public query({ caller }) func getAllRegisteredUsers() : async [(Principal, Principal)] {  // user -> node canister
    if (not isAdmin(caller)) return [];
    registry.entries().toArray();
  };

  public shared({ caller }) func getNodeStatus(user: Principal) : async ?Types.NodeStatus {
    if (not isAdmin(caller) and caller != user) return null;
    switch (registry.get(principalCompare, user)) {
      case (?canisterId) {
        let isPublic = Social.isPublicMode(accessModeFor(user));
        let nodeActor = actor(canisterId.toText()) : actor { getCyclesBalance : () -> async Nat };
        let cycles = try { await nodeActor.getCyclesBalance() } catch (_) { 0 };
        ?{ canisterId; isPublic; cycles };
      };
      case null { null };
    };
  };

  public shared({ caller }) func topUpNodeCycles(user: Principal, amount: Nat) : async () {
    if (not isAdmin(caller)) return;
    switch (registry.get(principalCompare, user)) {
      case (?canisterId) {
        await (with cycles = amount) (actor(canisterId.toText()) : actor { acceptCycles : () -> async () }).acceptCycles();
        _logAudit(caller, "topUpNodeCycles", "Topped up " # amount.toText() # " for " # user.toText());
      };
      case null {};
    };
  };

  public shared({ caller }) func blockUser(user: Principal, block: Bool) : async () {
    if (not isAdmin(caller)) return;
    if (block) {
      blockedUsers.add(principalCompare, user, ());
    } else {
      blockedUsers.remove(principalCompare, user);
    };
    _logAudit(caller, "blockUser", user.toText() # " blocked=" # debug_show(block));
  };

  public query func isBlocked(user: Principal) : async Bool {
    Option.isSome(blockedUsers.get(principalCompare, user));
  };

  public query({ caller }) func getAuditLog(offset : Nat, limit : Nat) : async [AuditLogEntry] {
    if (not isAdmin(caller)) { return [] };
    Social.pageAuditLog(auditLog, offset, limit)
  };

  // Friend helper (cross-cutting recommendation)
  public query func isFriendWith(userA: Principal, userB: Principal) : async Bool {
    isFriend(userA, userB)
  };

  // Unconsented adds are ignored. A pending request from `friend` is accepted.
  public shared({ caller }) func addFriend(friend : Principal) : async () {
    if (not signedIn(caller)) return;
    if (caller == friend) return;
    if (eitherBlocked(caller, friend)) return;
    if (hasPendingRequest(caller, friend)) {
      addMutualFriends(caller, friend);
      removeRequestsBetween(caller, friend);
    };
  };

  public shared({ caller }) func removeFriend(friend : Principal) : async () {
    if (not signedIn(caller)) return;
    removeMutualFriends(caller, friend);
    removeRequestsBetween(caller, friend);
  };

  public query({ caller }) func getFriends() : async [Principal] {
    switch (friendLists.get(principalCompare, caller)) {
      case (?friends) { friends };
      case null { [] };
    };
  };

  // Send friend request by username or principal
  public shared({ caller }) func sendFriendRequest(identifier: Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) {
      return #err("Log in first");
    };
    if (Text.size(identifier) == 0 or Text.size(identifier) > 128) {
      return #err("Username not found or invalid principal");
    };
    let resolved : ?Principal = resolveFriendIdentifier(identifier);
    switch (resolved) {
      case null { #err("Username not found or invalid principal") };
      case (?targetPrincipal) {
        if (caller == targetPrincipal) {
          return #err("You cannot send a friend request to yourself");
        };
        if (eitherBlocked(caller, targetPrincipal)) {
          return #err("Friend request blocked");
        };
        if (isFriend(caller, targetPrincipal) or isFriend(targetPrincipal, caller)) {
          return #err("Already friends");
        };
        if (hasPendingRequest(caller, targetPrincipal)) {
          addMutualFriends(caller, targetPrincipal);
          removeRequestsBetween(caller, targetPrincipal);
          return #ok(());
        };
        if (hasPendingRequest(targetPrincipal, caller)) {
          return #err("Friend request already sent");
        };
        if (pendingRequestsFor(targetPrincipal).size() >= Social.MAX_FRIEND_REQUESTS_PER_USER) {
          return #err("That user has too many pending friend requests");
        };
        addPendingRequest(targetPrincipal, caller);
        #ok(())
      };
    }
  };

  public query({ caller }) func getPendingFriendRequests() : async [FriendRequest] {
    pendingRequestsFor(caller)
  };

  public query({ caller }) func getOutgoingFriendRequests() : async [FriendRequest] {
    let buf = List.empty<FriendRequest>();
    for ((_, requests) in friendRequests.entries()) {
      for (request in requests.values()) {
        if (request.from == caller) { buf.add(request) };
      };
    };
    buf.toArray()
  };

  public shared({ caller }) func cancelFriendRequest(to : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not hasPendingRequest(to, caller)) {
      return #err("No outgoing friend request");
    };
    removePendingRequest(to, caller);
    #ok(())
  };

  // Accept friend request
  public shared({ caller }) func acceptFriendRequest(from: Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (eitherBlocked(caller, from)) {
      return #err("Friend request blocked");
    };
    if (not hasPendingRequest(caller, from)) {
      switch (friendRequests.get(principalCompare, caller)) {
        case null { #err("No pending requests") };
        case (?_) { #err("No such friend request") };
      }
    } else {
      addMutualFriends(caller, from);
      removeRequestsBetween(caller, from);
      #ok(())
    }
  };

  // Decline friend request
  public shared({ caller }) func declineFriendRequest(from: Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (friendRequests.get(principalCompare, caller)) {
      case (?requests) {
        let newRequests = requests.filter(func(r) { r.from != from });
        friendRequests.add(principalCompare, caller, newRequests);
        #ok(())
      };
      case null { #err("No pending requests") };
    };
  };

  public shared({ caller }) func blockPersonalUser(user : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (caller == user) {
      return #err("You cannot block yourself");
    };
    if (isPersonallyBlocked(caller, user)) {
      return #ok(());
    };
    let current = blockedList(caller);
    userBlocks.add(
      principalCompare,
      caller,
      Array.tabulate(current.size() + 1, func(i : Nat) : Principal {
        if (i < current.size()) current[i] else user
      }),
    );
    removeMutualFriends(caller, user);
    removeRequestsBetween(caller, user);
    #ok(())
  };

  public shared({ caller }) func unblockPersonalUser(user : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    userBlocks.add(
      principalCompare,
      caller,
      blockedList(caller).filter(func(p : Principal) : Bool { p != user }),
    );
    #ok(())
  };

  public query({ caller }) func getBlockedUsers() : async [Principal] {
    blockedList(caller)
  };

  // Generate a friend invitation
  public shared({ caller }) func generateFriendInvitation() : async Text {
      if (not signedIn(caller)) { return "" };
      pruneExpiredInvitations();
      if (countActiveInvites(caller) >= Social.MAX_ACTIVE_INVITES) {
        return "";
      };
      let entropy = await Random.blob();
      var token = blobToHex(entropy);
      var attempts : Nat = 0;
      while (Option.isSome(invitations.get(Text.compare, token)) and attempts < 4) {
        token := blobToHex(await Random.blob());
        attempts += 1;
      };
      if (token == "" or Option.isSome(invitations.get(Text.compare, token))) {
        return "";
      };
      let expiration = Time.now() + Social.INVITE_TTL_NS;
      invitations.add(Text.compare, token, { inviter = caller; expiration });
      invitationCounter += 1;
      return token;
  };

  // Accept a friend invitation
  public shared({ caller }) func acceptFriendInvitation(token: Text) : async Result.Result<(), Text> {
      if (not signedIn(caller)) { return #err("Log in first") };
      pruneExpiredInvitations();
      switch (invitations.get(Text.compare, token)) {
          case (null) { return #err("Invalid token") };
          case (?invitation) {
              if (Time.now() > invitation.expiration) {
                  invitations.remove(Text.compare, token);
                  return #err("Invitation expired");
              };
              if (caller == invitation.inviter) {
                return #err("You cannot accept your own invitation");
              };
              if (eitherBlocked(caller, invitation.inviter)) {
                return #err("Friend request blocked");
              };
              addMutualFriends(caller, invitation.inviter);
              removeRequestsBetween(caller, invitation.inviter);
              invitations.remove(Text.compare, token);
              return #ok(());
          };
      };
  };

  // NEW: cancelInvitation and getPendingInvitations
  public shared({ caller }) func cancelInvitation(token: Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (invitations.get(Text.compare, token)) {
      case (?inv) {
        if (inv.inviter == caller) {
          invitations.remove(Text.compare, token);
          return #ok(());
        } else { return #err("Not the inviter"); };
      };
      case null { #err("Invalid token"); };
    };
  };

  public query({ caller }) func getPendingInvitations() : async [(Text, Invitation)] {
    let now = Time.now();
    Iter.toArray(invitations.entries().filter(func((_, inv): (Text, Invitation)) : Bool {
      inv.inviter == caller and inv.expiration >= now
    }));
  };

  public query func lookupInvitation(token : Text) : async ?Invitation {
    switch (invitations.get(Text.compare, token)) {
      case (?invitation) {
        if (invitation.expiration < Time.now()) { null } else { ?invitation };
      };
      case null { null };
    };
  };

  // Internal helper
  private func _logAudit(user: Principal, action: Text, details: Text) {
    let oldLog = auditLog;
    auditLog := Array.tabulate(oldLog.size() + 1, func(i) = if (i < oldLog.size()) oldLog[i] else ({ timestamp = Time.now(); user; action; details }));
    if (auditLog.size() > Social.MAX_AUDIT_LOG) {
      let oldLog2 = auditLog;
      let excess = Nat.sub(oldLog2.size(), Social.MAX_AUDIT_LOG);
      auditLog := oldLog2.values().drop(excess).take(Social.MAX_AUDIT_LOG).toArray();
    };
  };

  // Node Visibility Management
  public shared({ caller }) func setNodeVisibility(isPublic : Bool) : async () {
    switch (registry.get(principalCompare, caller)) {
      case (?_canisterId) {
        setAccessMode(caller, Social.accessModeFromPublic(isPublic));
      };
      case null {
        // No canister for this user
      };
    };
  };

  public query({ caller }) func getNodeVisibility() : async ?Bool {
    switch (registry.get(principalCompare, caller)) {
      case (?_) { ?Social.isPublicMode(accessModeFor(caller)) };
      case null { nodeVisibility.get(principalCompare, caller) };
    }
  };

  public shared({ caller }) func setNodeAccessMode(mode : NodeAccessMode) : async Result.Result<(), Text> {
    switch (registry.get(principalCompare, caller)) {
      case null { #err("No node for this account") };
      case (?_) {
        setAccessMode(caller, mode);
        #ok(())
      };
    }
  };

  public query({ caller }) func getNodeAccessMode() : async ?NodeAccessMode {
    switch (registry.get(principalCompare, caller)) {
      case (?_) { ?accessModeFor(caller) };
      case null { null };
    }
  };

  public shared({ caller }) func requestNodeAccess(identifier : Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) {
      return #err("Log in first");
    };
    if (Text.size(identifier) == 0 or Text.size(identifier) > 128) {
      return #err("Node not found");
    };
    let resolved : ?Principal = resolveNodeOwnerIdentifier(identifier);
    switch (resolved) {
      case null { #err("Node not found") };
      case (?owner) {
        if (caller == owner) {
          return #err("You already own this node");
        };
        if (canAccessNode(caller, owner)) {
          return #err("You already have access to this node");
        };
        let existing = accessRequestsFor(owner);
        if (existing.find(func(r : NodeAccessRequest) : Bool { r.from == caller }) != null) {
          return #err("Access request already sent");
        };
        if (existing.size() >= Social.MAX_ACCESS_REQUESTS_PER_OWNER) {
          return #err("This node has too many pending access requests");
        };
        if (countOutgoingAccessRequests(caller) >= Social.MAX_OUTGOING_ACCESS_REQUESTS) {
          return #err("You have too many pending access requests");
        };
        let request : NodeAccessRequest = {
          from = caller;
          owner;
          timestamp = Time.now();
        };
        nodeAccessRequests.add(
          principalCompare,
          owner,
          Array.tabulate(existing.size() + 1, func(i : Nat) : NodeAccessRequest {
            if (i < existing.size()) existing[i] else request
          }),
        );
        #ok(())
      };
    }
  };

  public query({ caller }) func getNodeAccessRequests() : async [NodeAccessRequest] {
    accessRequestsFor(caller)
  };

  public shared({ caller }) func respondToNodeAccessRequest(from : Principal, approve : Bool) : async Result.Result<(), Text> {
    switch (registry.get(principalCompare, caller)) {
      case null { #err("No node for this account") };
      case (?nodeId) {
        let existing = accessRequestsFor(caller);
        if (existing.find(func(r : NodeAccessRequest) : Bool { r.from == from }) == null) {
          return #err("No such access request");
        };
        nodeAccessRequests.add(
          principalCompare,
          caller,
          existing.filter(func(r : NodeAccessRequest) : Bool { r.from != from }),
        );
        if (approve) {
          grantAllowlist(caller, from);
          let userNodeActor = actor(nodeId.toText()) : actor {
            addReader : (Principal) -> async ();
          };
          await userNodeActor.addReader(from);
        };
        #ok(())
      };
    }
  };

  // Owner-chosen label for the caller's node. Empty text clears it.
  public shared({ caller }) func setNodeTitle(title : Text) : async Result.Result<(), Text> {
    switch (registry.get(principalCompare, caller)) {
      case null { #err("No node for this account") };
      case (?_canisterId) {
        if (title == "") {
          nodeTitles.remove(principalCompare, caller);
          #ok(())
        } else if (Text.size(title) > 48) {
          #err("Title must be 48 characters or fewer")
        } else {
          nodeTitles.add(principalCompare, caller, title);
          #ok(())
        }
      };
    }
  };

  public query({ caller }) func getNodeTitle() : async ?Text {
    nodeTitles.get(principalCompare, caller);
  };

  // Get Allowed Users
  public query({ caller }) func getAllowedUsers() : async [Principal] {
    switch (accessControl.get(principalCompare, caller)) {
      case (?allowedMap) {
        allowedMap.keys().toArray()
      };
      case null { [] };
    };
  };

  func directoryNodeFor(owner : Principal, canisterId : Principal) : DirectoryNode {
    let username = switch (usernameFor(owner)) {
      case (?name) { name };
      case null { owner.toText() };
    };
    {
      canisterId;
      owner;
      isPublic = Social.isPublicMode(accessModeFor(owner));
      username;
      title = nodeTitles.get(principalCompare, owner);
    }
  };

  // Open Directory Standard: metadata for this directory. Query, 0 cycles.
  public query func getDirectoryInfo() : async DirectoryInfo {
    OpenDirectory.otherlandDirectoryInfo()
  };

  // Open Directory Standard: nodes the caller can see. Query, 0 cycles.
  public query({ caller }) func listNodes() : async [DirectoryNode] {
    let buf = List.empty<DirectoryNode>();
    for ((owner, canisterId) in registry.entries()) {
      if (canAccessNode(caller, owner)) {
        buf.add(directoryNodeFor(owner, canisterId));
      }
    };
    buf.toArray()
  };

  // Open Directory Standard: inspect one registered node. Query, 0 cycles.
  public query({ caller }) func getNode(canisterId : Principal) : async ?DirectoryNode {
    for ((owner, registeredId) in registry.entries()) {
      if (registeredId == canisterId and canAccessNode(caller, owner)) {
        return ?directoryNodeFor(owner, registeredId);
      }
    };
    null
  };

  // Get List of all Canisters with Access
  public query({ caller }) func getAccessibleCanisters() : async [(Principal, Principal, Bool)] {
    let buf = List.empty<(Principal, Principal, Bool)>();
    for ((owner, canisterId) in registry.entries()) {
      let isPublic = Social.isPublicMode(accessModeFor(owner));
      if (canAccessNode(caller, owner)) {
        buf.add((canisterId, owner, isPublic));
      }
    };
    return buf.toArray();
  };

  // Get List of all Canisters with Details (username, cycles only for owner)
  public shared({ caller }) func getAccessibleCanistersWithDetails() : async [CanisterDetails] {
    let buf = List.empty<CanisterDetails>();
    for ((owner, canisterId) in registry.entries()) {
      let isPublic = Social.isPublicMode(accessModeFor(owner));
      if (canAccessNode(caller, owner)) {
        let username = switch (usernameFor(owner)) {
          case (?name) { name };
          case null { owner.toText() };
        };
        let cycles = if (caller == owner) {
          let nodeActor = actor(canisterId.toText()) : actor { getCyclesBalance : () -> async Nat };
          ?(try { await nodeActor.getCyclesBalance() } catch (_) { 0 })
        } else {
          null
        };
        buf.add({
          canisterId;
          owner;
          username;
          isPublic;
          cycles;
          title = nodeTitles.get(principalCompare, owner);
        });
      }
    };
    return buf.toArray();
  };

  // Request a new canister
  public shared({ caller }) func requestCanister() : async Result.Result<Principal, Text> {
    if (caller.isAnonymous()) {
      return #err("Anonymous principals cannot request a canister.");
    };
    if (Option.isSome(blockedUsers.get(principalCompare, caller))) {
      return #err("User is blocked.");
    };
    if (not isWasmReady) {
      return #err("WASM module is not ready or is being updated. Please try again later.");
    };

    // Cap User canisters at 1 (remove if unwanted)
    switch (registry.get(principalCompare, caller)) {
      case (?canisterId) {
        return #ok(canisterId); // Return existing canister ID
      };
      case null {

        // Guard against administrator running out of cycles
        if (Cycles.balance() < 2_500_000_000_000) {
          return #err("Administrator canister has insufficient cycles. Top it up with: icp canister top-up administrator --amount 20T");
        };

        Debug.print("=== requestCanister start - balance: " # Cycles.balance().toText());

        let ic = IcManagement.management();

        // 2.5x margin applied to measured usage
        let { canister_id } = await (with cycles = 1_200_000_000_000) ic.create_canister();

        Debug.print("create_canister done - balance now: " # Cycles.balance().toText());

        // Install the WASM module
        switch (wasmModule) {
          case (?wasmModuleBlob) {
            // 2.5x margin for install + buffer for the init call
            await (with cycles = 100_000_000) ic.install_code({
              canister_id;
              wasm_module = wasmModuleBlob;
              arg = Array.toBlob([]); // Empty args
              mode = #install;
            });
            Debug.print("install_code done - balance now: " # Cycles.balance().toText());
          };
          case null {
            return #err("WASM module not available.");
          };
        };

        // Initialize the user canister with the owner
        let userCanister = actor(canister_id.toText()) : actor {
          init : (Principal) -> async ();
        };
        // Extra cycles for the init call (small but safe)
        await (with cycles = 100_000_000) userCanister.init(caller);
        Debug.print("init done - balance now: " # Cycles.balance().toText());

        // Register the canister and set up access control
        registry.add(principalCompare, caller, canister_id);
        setAccessMode(caller, #allowlist); // Default to private allowlist
        let allowedMap = Map.empty<Principal, ()>();
        allowedMap.add(principalCompare, caller, ()); // Owner is always allowed
        accessControl.add(principalCompare, caller, allowedMap);
        Debug.print("=== requestCanister finished successfully");
        return #ok(canister_id);
      };
    };
  };

  // Get canister ID if the caller is authorized
  public query({ caller }) func getCanisterId(user : Principal) : async ?Principal {
    if (canAccessNode(caller, user)) {
      registry.get(principalCompare, user)
    } else {
      null
    }
  };

  // Add user to allowed list for a node
  public shared({ caller }) func addAllowedUser(nodeId: Principal, user: Principal) : async Result.Result<(), Text> {
      if (not signedIn(caller)) {
          return #err("Log in first");
      };
      switch (registry.get(principalCompare, caller)) {
          case (?ownedNodeId) {
              if (ownedNodeId != nodeId) {
                  return #err("Not the owner of this node");
              };
              grantAllowlist(caller, user);
              // Update the user node canister
              let userNodeActor = actor(nodeId.toText()) : actor {
                  addReader : (Principal) -> async ();
              };
              await userNodeActor.addReader(user);
              return #ok(());
          };
          case null {
              return #err("No node found for this user");
          };
      };
  };

  // Batch allow-list grant: one Administrator update and one user_node hop.
  public shared({ caller }) func addAllowedUsers(nodeId: Principal, users: [Principal]) : async Result.Result<Nat, Text> {
      if (not signedIn(caller)) {
          return #err("Log in first");
      };
      if (users.size() == 0) {
          return #ok(0);
      };
      if (users.size() > Social.MAX_ALLOW_BATCH) {
          return #err("Too many users in one allow-list batch");
      };
      switch (registry.get(principalCompare, caller)) {
          case (?ownedNodeId) {
              if (ownedNodeId != nodeId) {
                  return #err("Not the owner of this node");
              };
              var added : Nat = 0;
              for (user in users.values()) {
                  if (user != caller and not isOnAllowlist(caller, user)) {
                      grantAllowlist(caller, user);
                      added += 1;
                  };
              };
              let userNodeActor = actor(nodeId.toText()) : actor {
                  addReaders : ([Principal]) -> async ();
                  addReader : (Principal) -> async ();
              };
              try {
                  await userNodeActor.addReaders(users);
              } catch (_) {
                  for (user in users.values()) {
                      await userNodeActor.addReader(user);
                  };
              };
              return #ok(added);
          };
          case null {
              return #err("No node found for this user");
          };
      };
  };

  // Remove an allowed principal (only callable by the owner)
  public shared({ caller }) func removeAllowed(allowed : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (registry.get(principalCompare, caller)) {
      case (?nodeId) {
        switch (accessControl.get(principalCompare, caller)) {
          case null {
            return #err("No access control entry for this user.");
          };
          case (?allowedMap) {
            let userNodeActor = actor (nodeId.toText()) : actor {
              removeReader : (Principal) -> async ();
            };
            try {
              await userNodeActor.removeReader(allowed);
            } catch (_) {
              return #err("Could not revoke node access");
            };
            allowedMap.remove(principalCompare, allowed);
            return #ok(());
          };
        };
      };
      case null {
        return #err("No canister found for this user.");
      };
    };
  };

  // Upload WASM module (admin only)
  public shared({ caller }) func uploadWasmModule(wasmModuleBlob : Blob) : async Result.Result<(), Text> {
    if (not isAdmin(caller)) {
      return #err("Unauthorized");
    };
    if (wasmModuleBlob.size() == 0) {
      return #err("Empty WASM module");
    };
    isWasmReady := false; // Mark as not ready during upload
    wasmModule := ?wasmModuleBlob;
    isWasmReady := true; // Mark as ready after upload completes
    _logAudit(caller, "uploadWasmModule", "WASM module updated (" # wasmModuleBlob.size().toText() # " bytes)");
    #ok(())
  };

  // Upgrade the admin's own node with the uploaded WASM module.
  public shared({ caller }) func upgradeCanister() : async Result.Result<(), Text> {
    if (not isAdmin(caller)) {
      return #err("Unauthorized");
    };
    switch (registry.get(principalCompare, caller)) {
      case (?canisterId) {
        switch (wasmModule) {
          case (?wasmModuleBlob) {
            let ic = IcManagement.management();
            await ic.install_code({
              canister_id = canisterId;
              wasm_module = wasmModuleBlob;
              arg = Array.toBlob([]);
              mode = #upgrade(?{
                skip_pre_upgrade = null;
                wasm_memory_persistence = ?#keep;
              });
            });
            return #ok(());
          };
          case null {
            return #err("WASM module not available.");
          };
        };
      };
      case null {
        return #err("No canister found for this user.");
      };
    };
  };

  // Username management
  public query func isUsernameTaken(name: Text) : async Bool {
    Option.isSome(lookupUsername(name))
  };

  public query func resolveUsername(name : Text) : async ?Principal {
    lookupUsername(name)
  };

  public shared({ caller }) func registerUsername(name: Text, user: Principal) : async Result.Result<(), Text> {
    // Only the user themselves, an admin, or a registered user-node for that user may register.
    let callerIsUserNode = switch (registry.get(principalCompare, user)) {
      case (?nodeId) { caller == nodeId };
      case null { false };
    };
    if (caller != user and not isAdmin(caller) and not callerIsUserNode) {
      return #err("Unauthorized");
    };
    if (Text.size(name) < 3 or Text.size(name) > 32) {
      return #err("Username must be 3-32 characters");
    };
    switch (lookupUsername(name)) {
      case (?owner) {
        if (owner != user) {
          return #err("Username already taken");
        };
      };
      case null {};
    };
    releaseUsernames(user);
    usernames.add(Text.compare, name, user);
    _logAudit(user, "registerUsername", "Registered username: " # name);
    #ok(())
  };

  public query func getUsername(user: Principal) : async ?Text {
    usernameFor(user)
  };

  // Used by user_node.joinSession so public/friends visitors can enter without a permanent allowlist row.
  public query({ caller }) func callerCanAccessNode(owner : Principal) : async Bool {
    canAccessNode(caller, owner)
  };

  public query func canPrincipalAccessNode(visitor : Principal, owner : Principal) : async Bool {
    canAccessNode(visitor, owner)
  };

  public query({ caller }) func getNodeRoles() : async [(Principal, NodeRole)] {
    nodeRolesForOwner(caller)
  };

  public query({ caller }) func getNodeRolesFor(owner : Principal) : async [(Principal, NodeRole)] {
    if (not canManageNode(owner, caller) and caller != owner) { return [] };
    nodeRolesForOwner(owner)
  };

  func nodeRolesForOwner(owner : Principal) : [(Principal, NodeRole)] {
    switch (nodeRoles.get(principalCompare, owner)) {
      case (?roleMap) { roleMap.entries().toArray() };
      case null { [] };
    }
  };

  public query({ caller }) func getMyNodeRole(owner : Principal) : async NodeRole {
    roleFor(owner, caller)
  };

  public query({ caller }) func getAllowedUsersFor(owner : Principal) : async [Principal] {
    if (not canManageNode(owner, caller)) { return [] };
    switch (accessControl.get(principalCompare, owner)) {
      case (?allowedMap) { allowedMap.keys().toArray() };
      case null { [] };
    }
  };

  public query({ caller }) func getNodeAccessModeFor(owner : Principal) : async ?NodeAccessMode {
    if (not canManageNode(owner, caller)) { return null };
    ?accessModeFor(owner)
  };

  public query({ caller }) func getNodeTitleFor(owner : Principal) : async ?Text {
    if (not canManageNode(owner, caller)) { return null };
    nodeTitles.get(principalCompare, owner)
  };

  public shared({ caller }) func setNodeAccessModeFor(owner : Principal, mode : NodeAccessMode) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not canManageNode(owner, caller)) { return #err("Unauthorized") };
    switch (nodeIdFor(owner)) {
      case null { #err("No node for this account") };
      case (?_) {
        setAccessMode(owner, mode);
        #ok(())
      };
    }
  };

  public shared({ caller }) func setNodeTitleFor(owner : Principal, title : Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not canManageNode(owner, caller)) { return #err("Unauthorized") };
    if (title == "") {
      nodeTitles.remove(principalCompare, owner);
      #ok(())
    } else if (Text.size(title) > 48) {
      #err("Title must be 48 characters or fewer")
    } else {
      nodeTitles.add(principalCompare, owner, title);
      #ok(())
    }
  };

  func assignNodeRole(owner : Principal, caller : Principal, user : Principal, role : NodeRole) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    let callerRole = callerRoleOn(owner, caller);
    if (not Presence.roleCanAssignRoles(callerRole)) { return #err("Unauthorized") };
    if (user == owner) { return #err("The node owner already has full control") };
    switch (role) {
      case (#owner) { return #err("Owner cannot be assigned") };
      case (_) {};
    };
    let current = roleFor(owner, user);
    let roleIsAdmin = switch (role) { case (#admin) { true }; case (_) { false } };
    let currentIsAdmin = switch (current) { case (#admin) { true }; case (_) { false } };
    let touchesAdmin = roleIsAdmin or currentIsAdmin;
    if (touchesAdmin and not Presence.roleCanAssignAdmin(callerRole)) {
      return #err("Only the owner can set or remove Administrators");
    };
    switch (nodeIdFor(owner)) {
      case null { #err("No node for this account") };
      case (?nodeId) {
        let roleMap = rolesFor(owner);
        if (roleMap.size() >= Presence.MAX_NODE_ROLES and Option.isNull(roleMap.get(principalCompare, user))) {
          return #err("This node has too many role assignments");
        };
        switch (role) {
          case (#user) { roleMap.remove(principalCompare, user) };
          case (_) { roleMap.add(principalCompare, user, role) };
        };
        let userNodeActor = actor(nodeId.toText()) : actor {
          grantWriteAccess : (Principal) -> async ();
          revokeWriteAccess : (Principal) -> async ();
          setModerator : (Principal, Bool) -> async ();
          setGuest : (Principal, Bool) -> async ();
        };
        if (Presence.roleCanBuild(role)) {
          await userNodeActor.grantWriteAccess(user);
        } else {
          await userNodeActor.revokeWriteAccess(user);
        };
        await userNodeActor.setModerator(user, Presence.roleCanModerate(role));
        await userNodeActor.setGuest(user, switch (role) { case (#guest) { true }; case (_) { false } });
        #ok(())
      };
    }
  };

  public shared({ caller }) func setNodeRole(user : Principal, role : NodeRole) : async Result.Result<(), Text> {
    await assignNodeRole(caller, caller, user, role)
  };

  public shared({ caller }) func setNodeRoleFor(owner : Principal, user : Principal, role : NodeRole) : async Result.Result<(), Text> {
    await assignNodeRole(owner, caller, user, role)
  };

  // Motoko reserves `heartbeat` as a system timer hook, so the client-facing
  // presence pulse is `recordHeartbeat`. It stores one timestamp per principal.
  public shared({ caller }) func recordHeartbeat() : async () {
    if (caller.isAnonymous()) { return };
    lastSeen.add(principalCompare, caller, Time.now());
    if (lastSeen.size() > Presence.PRESENCE_PRUNE_WATERMARK) {
      persistLastSeen();
    };
  };

  public shared({ caller }) func recordPresence(world : Types.PresenceWorld) : async () {
    if (caller.isAnonymous()) { return };
    lastSeen.add(principalCompare, caller, Time.now());
    presenceWorlds.add(principalCompare, caller, world);
    if (lastSeen.size() > Presence.PRESENCE_PRUNE_WATERMARK) {
      persistLastSeen();
    };
  };

  func visiblePresenceWorld(viewer : Principal, friend : Principal) : ?Types.PresenceWorld {
    switch (presenceWorlds.get(principalCompare, friend)) {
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
                    for ((registeredOwner, registeredId) in registry.entries()) {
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
            if (Presence.sharePresenceWorld(true, canAccessNode(viewer, owner))) { ?world } else { null }
          };
        }
      };
    }
  };

  public query({ caller }) func getFriendPresence() : async [FriendPresence] {
    let now = Time.now();
    let friends = switch (friendLists.get(principalCompare, caller)) {
      case (?list) { list };
      case null { [] };
    };
    friends.map<Principal, FriendPresence>(func(friend) {
      let seen = lastSeen.get(principalCompare, friend).get(0);
      {
        friend;
        lastSeen = seen;
        status = Presence.presenceStatus(seen, now);
        world = visiblePresenceWorld(caller, friend);
      }
    })
  };

  public shared({ caller }) func recordTreehouseHost(peerId : Text, open : Bool) : async () {
    if (caller.isAnonymous()) { return };
    let trimmed = peerId.trim(#text " \t\n\r");
    if (trimmed == "" or Text.size(trimmed) > 128) {
      treehouseHosts.remove(principalCompare, caller);
      return;
    };
    treehouseHosts.add(principalCompare, caller, { peerId = trimmed; open });
    lastSeen.add(principalCompare, caller, Time.now());
  };

  public query({ caller }) func getFriendTreehouses() : async [Types.FriendTreehouse] {
    let friends = switch (friendLists.get(principalCompare, caller)) {
      case (?list) { list };
      case null { [] };
    };
    let rows = List.empty<Types.FriendTreehouse>();
    for (friend in friends.values()) {
      switch (treehouseHosts.get(principalCompare, friend)) {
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
