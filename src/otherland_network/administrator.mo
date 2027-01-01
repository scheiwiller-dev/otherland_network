// Administrator actor entrypoint: Otherland directory, node factory, social graph,
// and friend presence. Stable arrays stay on this actor so upgrades keep the
// existing heap layout. Domain logic lives in `administrator/` modules.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Cycles "mo:core/Cycles";
import Blob "mo:core/Blob";
import Option "mo:core/Option";
import Result "mo:core/Result";
import Iter "mo:core/Iter";
import Array "mo:core/Array";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Time "mo:core/Time";
import Debug "mo:core/Debug";
import Random "mo:core/Random";
import Timer "mo:core/Timer";

import Types "common/types";
import Compare "common/compare";
import Social "common/social";
import Presence "common/presence";
import OpenDirectory "common/openDirectory";
import IcManagement "common/ic_management";
import Runtime "administrator/runtime";
import Admin "administrator/admin";
import Friends "administrator/friends";
import Registry "administrator/registry";
import Discovery "administrator/discovery";
import Lifecycle "administrator/lifecycle";

actor Administrator {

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
  type NodeError = {
    #unauthorized;
    #notFound;
    #limitReached;
    #invalidInput;
    #conflict;
    #internal : Text;
  };

  // Stable variables. Names and types must stay identical across upgrades.
  // Placeholder until the first Internet Identity claims admin with the setup token.
  var _adminPrincipal : Principal = Principal.fromText("2vxsx-fae");
  var _adminIsSet : Bool = false;
  var _setupToken : ?Text = null;
  var registryEntries : [(Principal, Principal)] = [];
  var wasmModule : ?Blob = null;
  var wasmFingerprint : Text = "";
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
  var autoUpgradeEntries : [(Principal, Bool)] = [];
  var nodeWasmHashEntries : [(Principal, Text)] = [];

  transient var rt = Runtime.restore(
    registryEntries,
    accessControlEntries,
    friendListsEntries,
    friendRequestsEntries,
    invitationsEntries,
    nodeVisibilityEntries,
    blockedUsersEntries,
    auditLogEntries,
    usernameEntries,
    nodeTitleEntries,
    userBlocksEntries,
    nodeAccessModeEntries,
    nodeAccessRequestsEntries,
    nodeRolesEntries,
    lastSeenEntries,
    presenceWorldEntries,
    treehouseHostEntries,
    autoUpgradeEntries,
    nodeWasmHashEntries,
  );

  system func preupgrade() {
    let snap = Runtime.snapshot(rt);
    registryEntries := snap.registryEntries;
    accessControlEntries := snap.accessControlEntries;
    friendListsEntries := snap.friendListsEntries;
    friendRequestsEntries := snap.friendRequestsEntries;
    invitationsEntries := snap.invitationsEntries;
    nodeVisibilityEntries := snap.nodeVisibilityEntries;
    blockedUsersEntries := snap.blockedUsersEntries;
    auditLogEntries := snap.auditLogEntries;
    usernameEntries := snap.usernameEntries;
    nodeTitleEntries := snap.nodeTitleEntries;
    userBlocksEntries := snap.userBlocksEntries;
    nodeAccessModeEntries := snap.nodeAccessModeEntries;
    nodeAccessRequestsEntries := snap.nodeAccessRequestsEntries;
    nodeRolesEntries := snap.nodeRolesEntries;
    lastSeenEntries := snap.lastSeenEntries;
    presenceWorldEntries := snap.presenceWorldEntries;
    treehouseHostEntries := snap.treehouseHostEntries;
    autoUpgradeEntries := snap.autoUpgradeEntries;
    nodeWasmHashEntries := snap.nodeWasmHashEntries;
  };

  system func postupgrade() {
    rt := Runtime.restore(
      registryEntries,
      accessControlEntries,
      friendListsEntries,
      friendRequestsEntries,
      invitationsEntries,
      nodeVisibilityEntries,
      blockedUsersEntries,
      auditLogEntries,
      usernameEntries,
      nodeTitleEntries,
      userBlocksEntries,
      nodeAccessModeEntries,
      nodeAccessRequestsEntries,
      nodeRolesEntries,
      lastSeenEntries,
      presenceWorldEntries,
      treehouseHostEntries,
      autoUpgradeEntries,
      nodeWasmHashEntries,
    );
  };

  func isAdmin(caller : Principal) : Bool {
    Admin.isAdmin(_adminIsSet, _adminPrincipal, caller)
  };

  func signedIn(caller : Principal) : Bool {
    Admin.signedIn(caller)
  };

  func _logAudit(user : Principal, action : Text, details : Text) {
    Admin.logAudit(rt, user, action, details);
  };

  // One token, printed to the controller-only canister log. Claiming it clears it.
  func publishSetupToken() : async () {
    if (_adminIsSet or Option.isSome(_setupToken)) return;
    let entropy = await Random.blob();
    if (_adminIsSet or Option.isSome(_setupToken)) return;
    let token = Admin.blobToHex(entropy);
    _setupToken := ?token;
    Debug.print("Administrator one-time admin setup token: " # token);
  };

  ignore Timer.setTimer<system>(#seconds 0, publishSetupToken);

  /// Query (0 cycles): true after the first admin claim.
  public query func isAdminConfigured() : async Bool {
    _adminIsSet
  };

  /// Query (0 cycles): true when the caller is the current admin principal.
  public query({ caller }) func callerIsAdmin() : async Bool {
    isAdmin(caller)
  };

  /// Query (0 cycles): Administrator cycle balance. Admin-only; otherwise null.
  public query({ caller }) func getCyclesBalance() : async ?Nat {
    if (not isAdmin(caller)) return null;
    ?Cycles.balance()
  };

  /// Update: one-time setup-token claim of the admin principal.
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

  /// Update: transfer admin. Admin-only; silent no-op otherwise.
  public shared({ caller }) func setAdmin(newAdmin: Principal) : async () {
    if (not isAdmin(caller)) return;
    _adminPrincipal := newAdmin;
    _logAudit(caller, "setAdmin", "New admin set");
  };

  /// Query (0 cycles): full owner-to-node registry. Admin-only; otherwise empty.
  public query({ caller }) func getAllRegisteredUsers() : async [(Principal, Principal)] {
    if (not isAdmin(caller)) return [];
    rt.registry.entries().toArray();
  };

  /// Update: node id, public flag, and cycles. Admin or that user only.
  public shared({ caller }) func getNodeStatus(user: Principal) : async ?Types.NodeStatus {
    if (not isAdmin(caller) and caller != user) return null;
    switch (rt.registry.get(Compare.principalCompare, user)) {
      case (?canisterId) {
        let isPublic = Social.isPublicMode(Registry.accessModeFor(rt, user));
        let cycles = await Lifecycle.nodeCycles(canisterId);
        ?{ canisterId; isPublic; cycles };
      };
      case null { null };
    };
  };

  /// Update: admin sends cycles to a registered node.
  public shared({ caller }) func topUpNodeCycles(user: Principal, amount: Nat) : async () {
    if (not isAdmin(caller)) return;
    switch (rt.registry.get(Principal.compare, user)) {
      case (?canisterId) {
        await Lifecycle.topUpNode(canisterId, amount);
        _logAudit(caller, "topUpNodeCycles", "Topped up " # amount.toText() # " for " # user.toText());
      };
      case null {};
    };
  };

  /// Update: set or clear a global block. Admin-only; silent no-op otherwise.
  public shared({ caller }) func blockUser(user: Principal, block: Bool) : async () {
    if (not isAdmin(caller)) return;
    Admin.setBlocked(rt, user, block);
    _logAudit(caller, "blockUser", user.toText() # " blocked=" # debug_show(block));
  };

  /// Query (0 cycles): true when the principal is globally blocked.
  public query func isBlocked(user: Principal) : async Bool {
    Admin.isBlocked(rt, user)
  };

  /// Query (0 cycles): paged admin audit log. Admin-only; otherwise empty.
  public query({ caller }) func getAuditLog(offset : Nat, limit : Nat) : async [AuditLogEntry] {
    if (not isAdmin(caller)) { return [] };
    Social.pageAuditLog(rt.auditLog, offset, limit)
  };

  /// Query (0 cycles): true when the two principals are mutual friends.
  public query func isFriendWith(userA: Principal, userB: Principal) : async Bool {
    Friends.isFriend(rt, userA, userB)
  };

  /// Update: accept a pending request by adding a mutual friendship. Silent guards.
  public shared({ caller }) func addFriend(friend : Principal) : async () {
    if (not signedIn(caller)) return;
    if (caller == friend) return;
    if (Friends.eitherBlocked(rt, caller, friend)) return;
    if (Friends.hasPendingRequest(rt, caller, friend)) {
      if (not Friends.canAddMutualFriends(rt, caller, friend)) { return };
      Friends.addMutualFriends(rt, caller, friend);
      Friends.removeRequestsBetween(rt, caller, friend);
    };
  };

  /// Update: drop a mutual friendship for the caller.
  public shared({ caller }) func removeFriend(friend : Principal) : async () {
    if (not signedIn(caller)) return;
    Friends.removeMutualFriends(rt, caller, friend);
    Friends.removeRequestsBetween(rt, caller, friend);
  };

  /// Query (0 cycles): the caller's friend list.
  public query({ caller }) func getFriends() : async [Principal] {
    switch (rt.friendLists.get(Principal.compare, caller)) {
      case (?friends) { friends };
      case null { [] };
    };
  };

  /// Update: send a friend request by username or principal text.
  public shared({ caller }) func sendFriendRequest(identifier: Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) {
      return #err("Log in first");
    };
    if (not Social.identifierAllowed(identifier)) {
      return #err("Username not found or invalid principal");
    };
    let resolved : ?Principal = Friends.resolveFriendIdentifier(rt, identifier);
    switch (resolved) {
      case null { #err("Username not found or invalid principal") };
      case (?targetPrincipal) {
        if (caller == targetPrincipal) {
          return #err("You cannot send a friend request to yourself");
        };
        if (Friends.eitherBlocked(rt, caller, targetPrincipal)) {
          return #err("Friend request blocked");
        };
        if (Friends.isFriend(rt, caller, targetPrincipal) or Friends.isFriend(rt, targetPrincipal, caller)) {
          return #err("Already friends");
        };
        if (Friends.hasPendingRequest(rt, caller, targetPrincipal)) {
          if (not Friends.canAddMutualFriends(rt, caller, targetPrincipal)) {
            return #err("Friend list is full");
          };
          Friends.addMutualFriends(rt, caller, targetPrincipal);
          Friends.removeRequestsBetween(rt, caller, targetPrincipal);
          return #ok(());
        };
        if (Friends.hasPendingRequest(rt, targetPrincipal, caller)) {
          return #err("Friend request already sent");
        };
        if (Friends.pendingRequestsFor(rt, targetPrincipal).size() >= Social.MAX_FRIEND_REQUESTS_PER_USER) {
          return #err("That user has too many pending friend requests");
        };
        Friends.addPendingRequest(rt, targetPrincipal, caller);
        #ok(())
      };
    }
  };

  /// Query (0 cycles): incoming friend requests for the caller.
  public query({ caller }) func getPendingFriendRequests() : async [FriendRequest] {
    Friends.pendingRequestsFor(rt, caller)
  };

  /// Query (0 cycles): outgoing friend requests from the caller.
  public query({ caller }) func getOutgoingFriendRequests() : async [FriendRequest] {
    Friends.outgoingFriendRequests(rt, caller)
  };

  /// Update: cancel an outgoing friend request.
  public shared({ caller }) func cancelFriendRequest(to : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not Friends.hasPendingRequest(rt, to, caller)) {
      return #err("No outgoing friend request");
    };
    Friends.removePendingRequest(rt, to, caller);
    #ok(())
  };

  /// Update: accept an incoming friend request and add mutual friendship.
  public shared({ caller }) func acceptFriendRequest(from: Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (Friends.eitherBlocked(rt, caller, from)) {
      return #err("Friend request blocked");
    };
    if (not Friends.hasPendingRequest(rt, caller, from)) {
      switch (rt.friendRequests.get(Principal.compare, caller)) {
        case null { #err("No pending requests") };
        case (?_) { #err("No such friend request") };
      }
    } else {
      if (not Friends.canAddMutualFriends(rt, caller, from)) {
        return #err("Friend list is full");
      };
      Friends.addMutualFriends(rt, caller, from);
      Friends.removeRequestsBetween(rt, caller, from);
      #ok(())
    }
  };

  /// Update: decline an incoming friend request.
  public shared({ caller }) func declineFriendRequest(from: Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (rt.friendRequests.get(Principal.compare, caller)) {
      case (?requests) {
        let newRequests = requests.filter(func(r) { r.from != from });
        rt.friendRequests.add(Principal.compare, caller, newRequests);
        #ok(())
      };
      case null { #err("No pending requests") };
    };
  };

  /// Update: add a personal block for the caller.
  public shared({ caller }) func blockPersonalUser(user : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (caller == user) {
      return #err("You cannot block yourself");
    };
    if (Friends.isPersonallyBlocked(rt, caller, user)) {
      return #ok(());
    };
    let current = Friends.blockedList(rt, caller);
    if (current.size() >= Social.MAX_PERSONAL_BLOCKS) {
      return #err("Block list is full");
    };
    rt.userBlocks.add(
      Principal.compare,
      caller,
      Array.tabulate(current.size() + 1, func(i : Nat) : Principal {
        if (i < current.size()) current[i] else user
      }),
    );
    Friends.removeMutualFriends(rt, caller, user);
    Friends.removeRequestsBetween(rt, caller, user);
    #ok(())
  };

  /// Update: remove a personal block for the caller.
  public shared({ caller }) func unblockPersonalUser(user : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    rt.userBlocks.add(
      Principal.compare,
      caller,
      Friends.blockedList(rt, caller).filter(func(p : Principal) : Bool { p != user }),
    );
    #ok(())
  };

  /// Query (0 cycles): the caller's personal block list.
  public query({ caller }) func getBlockedUsers() : async [Principal] {
    Friends.blockedList(rt, caller)
  };

  /// Update: mint a friend-invite token. Empty text on failure.
  public shared({ caller }) func generateFriendInvitation() : async Text {
      if (not signedIn(caller)) { return "" };
      Friends.pruneExpiredInvitations(rt);
      if (Friends.countActiveInvites(rt, caller) >= Social.MAX_ACTIVE_INVITES) {
        return "";
      };
      let entropy = await Random.blob();
      var token = Admin.blobToHex(entropy);
      var attempts : Nat = 0;
      while (Option.isSome(rt.invitations.get(Text.compare, token)) and attempts < 4) {
        token := Admin.blobToHex(await Random.blob());
        attempts += 1;
      };
      if (token == "" or Option.isSome(rt.invitations.get(Text.compare, token))) {
        return "";
      };
      let expiration = Time.now() + Social.INVITE_TTL_NS;
      rt.invitations.add(Text.compare, token, { inviter = caller; expiration });
      invitationCounter += 1;
      return token;
  };

  /// Update: accept a friend-invite token.
  public shared({ caller }) func acceptFriendInvitation(token: Text) : async Result.Result<(), Text> {
      if (not signedIn(caller)) { return #err("Log in first") };
      if (not Social.inviteTokenAllowed(token)) { return #err("Invalid token") };
      Friends.pruneExpiredInvitations(rt);
      switch (rt.invitations.get(Text.compare, token)) {
          case (null) { return #err("Invalid token") };
          case (?invitation) {
              if (Time.now() > invitation.expiration) {
                  rt.invitations.remove(Text.compare, token);
                  return #err("Invitation expired");
              };
              if (caller == invitation.inviter) {
                return #err("You cannot accept your own invitation");
              };
              if (Friends.eitherBlocked(rt, caller, invitation.inviter)) {
                return #err("Friend request blocked");
              };
              if (not Friends.canAddMutualFriends(rt, caller, invitation.inviter)) {
                return #err("Friend list is full");
              };
              Friends.addMutualFriends(rt, caller, invitation.inviter);
              Friends.removeRequestsBetween(rt, caller, invitation.inviter);
              rt.invitations.remove(Text.compare, token);
              return #ok(());
          };
      };
  };

  /// Update: cancel an invite created by the caller.
  public shared({ caller }) func cancelInvitation(token: Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not Social.inviteTokenAllowed(token)) { return #err("Invalid token") };
    switch (rt.invitations.get(Text.compare, token)) {
      case (?inv) {
        if (inv.inviter == caller) {
          rt.invitations.remove(Text.compare, token);
          return #ok(());
        } else { return #err("Not the inviter"); };
      };
      case null { #err("Invalid token"); };
    };
  };

  /// Query (0 cycles): the caller's active invite tokens.
  public query({ caller }) func getPendingInvitations() : async [(Text, Invitation)] {
    let now = Time.now();
    Iter.toArray(rt.invitations.entries().filter(func((_, inv): (Text, Invitation)) : Bool {
      inv.inviter == caller and inv.expiration >= now
    }));
  };

  /// Query (0 cycles): public lookup of an invite token.
  public query func lookupInvitation(token : Text) : async ?Invitation {
    if (not Social.inviteTokenAllowed(token)) { return null };
    switch (rt.invitations.get(Text.compare, token)) {
      case (?invitation) {
        if (invitation.expiration < Time.now()) { null } else { ?invitation };
      };
      case null { null };
    };
  };

  /// Update: set the caller's node public or private and sync the node flag.
  public shared({ caller }) func setNodeVisibility(isPublic : Bool) : async () {
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?canisterId) {
        switch (await Lifecycle.syncNodePublic(canisterId, isPublic)) {
          case (#ok(())) {
            Registry.setAccessMode(rt, caller, Social.accessModeFromPublic(isPublic));
          };
          case (#err(_)) {};
        };
      };
      case null {};
    };
  };

  /// Query (0 cycles): the caller's node visibility, or null if none.
  public query({ caller }) func getNodeVisibility() : async ?Bool {
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?_) { ?Social.isPublicMode(Registry.accessModeFor(rt, caller)) };
      case null { rt.nodeVisibility.get(Principal.compare, caller) };
    }
  };

  /// Update: set the caller's node access mode (public, friends, or allowlist).
  public shared({ caller }) func setNodeAccessMode(mode : NodeAccessMode) : async Result.Result<(), Text> {
    switch (rt.registry.get(Principal.compare, caller)) {
      case null { #err("No node for this account") };
      case (?canisterId) {
        switch (await Lifecycle.syncNodePublic(canisterId, Social.isPublicMode(mode))) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            Registry.setAccessMode(rt, caller, mode);
            #ok(())
          };
        }
      };
    }
  };

  /// Query (0 cycles): the caller's node access mode, or null if none.
  public query({ caller }) func getNodeAccessMode() : async ?NodeAccessMode {
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?_) { ?Registry.accessModeFor(rt, caller) };
      case null { null };
    }
  };

  /// Update: ask a node owner for allow-list access.
  public shared({ caller }) func requestNodeAccess(identifier : Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) {
      return #err("Log in first");
    };
    if (not Social.identifierAllowed(identifier)) {
      return #err("Node not found");
    };
    let resolved : ?Principal = Registry.resolveNodeOwnerIdentifier(rt, identifier);
    switch (resolved) {
      case null { #err("Node not found") };
      case (?owner) {
        if (caller == owner) {
          return #err("You already own this node");
        };
        if (Registry.canAccessNode(rt, caller, owner)) {
          return #err("You already have access to this node");
        };
        let existing = Registry.accessRequestsFor(rt, owner);
        if (existing.find(func(r : NodeAccessRequest) : Bool { r.from == caller }) != null) {
          return #err("Access request already sent");
        };
        if (existing.size() >= Social.MAX_ACCESS_REQUESTS_PER_OWNER) {
          return #err("This node has too many pending access requests");
        };
        if (Registry.countOutgoingAccessRequests(rt, caller) >= Social.MAX_OUTGOING_ACCESS_REQUESTS) {
          return #err("You have too many pending access requests");
        };
        Registry.appendAccessRequest(rt, owner, {
          from = caller;
          owner;
          timestamp = Time.now();
        });
        #ok(())
      };
    }
  };

  /// Query (0 cycles): pending access requests for the caller's node.
  public query({ caller }) func getNodeAccessRequests() : async [NodeAccessRequest] {
    Registry.accessRequestsFor(rt, caller)
  };

  /// Update: approve or deny an access request and sync the node reader.
  public shared({ caller }) func respondToNodeAccessRequest(from : Principal, approve : Bool) : async Result.Result<(), Text> {
    switch (rt.registry.get(Principal.compare, caller)) {
      case null { #err("No node for this account") };
      case (?nodeId) {
        let existing = Registry.accessRequestsFor(rt, caller);
        if (existing.find(func(r : NodeAccessRequest) : Bool { r.from == from }) == null) {
          return #err("No such access request");
        };
        if (approve and not Registry.grantAllowlist(rt, caller, from)) {
          return #err("Allow-list is full");
        };
        if (approve) {
          let userNodeActor = actor(nodeId.toText()) : actor {
            addReader : (Principal) -> async Result.Result<(), NodeError>;
          };
          try {
            if (not Lifecycle.nodeErrorOk(await userNodeActor.addReader(from))) {
              return #err("Could not grant node access");
            };
          } catch (_) {
            return #err("Could not grant node access");
          };
        };
        Registry.dropAccessRequest(rt, caller, from);
        #ok(())
      };
    }
  };

  /// Update: set the caller's node title (length-capped).
  public shared({ caller }) func setNodeTitle(title : Text) : async Result.Result<(), Text> {
    switch (rt.registry.get(Principal.compare, caller)) {
      case null { #err("No node for this account") };
      case (?_canisterId) {
        if (title == "") {
          rt.nodeTitles.remove(Principal.compare, caller);
          #ok(())
        } else if (not Social.nodeTitleAllowed(title) or Text.size(title) > 48) {
          #err("Title must be 48 characters or fewer")
        } else {
          rt.nodeTitles.add(Principal.compare, caller, title);
          #ok(())
        }
      };
    }
  };

  /// Query (0 cycles): the caller's node title, or null.
  public query({ caller }) func getNodeTitle() : async ?Text {
    rt.nodeTitles.get(Principal.compare, caller);
  };

  /// Query (0 cycles): the caller's node allow-list.
  public query({ caller }) func getAllowedUsers() : async [Principal] {
    Registry.allowedUsersFor(rt, caller)
  };

  /// Query (0 cycles): Open Directory Standard metadata for this directory.
  public query func getDirectoryInfo() : async DirectoryInfo {
    OpenDirectory.otherlandDirectoryInfo()
  };

  /// Query (0 cycles): page of nodes the caller may see. Default 20, clamp 50.
  public query({ caller }) func listNodes(offset : Nat, limit : Nat) : async Types.DirectoryPage<DirectoryNode> {
    Registry.listVisibleNodesPage(rt, caller, offset, limit)
  };

  /// Query (0 cycles): one visible directory node, or null.
  public query({ caller }) func getNode(canisterId : Principal) : async ?DirectoryNode {
    Registry.findVisibleNode(rt, caller, canisterId)
  };

  /// Query (0 cycles): legacy page of accessible (id, owner, isPublic) rows.
  public query({ caller }) func getAccessibleCanisters(offset : Nat, limit : Nat) : async Types.DirectoryPage<(Principal, Principal, Bool)> {
    Registry.accessibleCanistersPage(rt, caller, offset, limit)
  };

  /// Query (0 cycles): details page. cycles is always null; look up own-node cycles separately.
  public query({ caller }) func getAccessibleCanistersWithDetails(offset : Nat, limit : Nat) : async Types.DirectoryPage<CanisterDetails> {
    Registry.accessibleCanisterDetailsPage(rt, caller, offset, limit)
  };

  /// Update: cycle balance of the caller's own node only.
  public shared({ caller }) func getOwnNodeCycles() : async ?Nat {
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?canisterId) { ?(await Lifecycle.nodeCycles(canisterId)) };
      case null { null };
    }
  };

  /// Update: cycle balance when canisterId is the caller's own node; otherwise null.
  public shared({ caller }) func getOwnedNodeCycles(canisterId : Principal) : async ?Nat {
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?ownedId) {
        if (ownedId != canisterId) { return null };
        ?(await Lifecycle.nodeCycles(canisterId))
      };
      case null { null };
    }
  };

  /// Update: return the caller's existing node, or create one if WASM is ready.
  public shared({ caller }) func requestCanister() : async Result.Result<Principal, Text> {
    if (caller.isAnonymous()) {
      return #err("Anonymous principals cannot request a canister.");
    };
    if (Admin.isBlocked(rt, caller)) {
      return #err("User is blocked.");
    };
    if (not isWasmReady) {
      return #err("WASM module is not ready or is being updated. Please try again later.");
    };

    switch (rt.registry.get(Principal.compare, caller)) {
      case (?canisterId) {
        return #ok(canisterId);
      };
      case null {
        if (Cycles.balance() < Lifecycle.MIN_PROVISION_BALANCE) {
          return #err("Administrator canister has insufficient cycles. Top it up with: icp canister top-up administrator --amount 20T");
        };
        if (not Lifecycle.beginProvision(rt, caller)) {
          return #err("A node is already being created for this account.");
        };

        Debug.print("=== requestCanister start - balance: " # Cycles.balance().toText());
        let ic = IcManagement.management();
        try {
          let { canister_id } = await (with cycles = Lifecycle.CREATE_CANISTER_CYCLES) ic.create_canister();
          Debug.print("create_canister done - balance now: " # Cycles.balance().toText());
          switch (wasmModule) {
            case (?wasmModuleBlob) {
              switch (await Lifecycle.installAndInit(wasmModuleBlob, canister_id, caller)) {
                case (#err(message)) {
                  Lifecycle.endProvision(rt, caller);
                  return #err(message);
                };
                case (#ok(())) {};
              };
            };
            case null {
              Lifecycle.endProvision(rt, caller);
              return #err("WASM module not available.");
            };
          };
          Lifecycle.registerNewNode(rt, caller, canister_id);
          ignore await Lifecycle.syncNodePublic(canister_id, false);
          Debug.print("=== requestCanister finished successfully");
          Lifecycle.endProvision(rt, caller);
          return #ok(canister_id);
        } catch (err) {
          Lifecycle.endProvision(rt, caller);
          throw err;
        };
      };
    };
  };

  /// Query (0 cycles): a user's node id when the caller may access that node.
  public query({ caller }) func getCanisterId(user : Principal) : async ?Principal {
    if (Registry.canAccessNode(rt, caller, user)) {
      rt.registry.get(Principal.compare, user)
    } else {
      null
    }
  };

  /// Update: add one allow-list principal and sync the node reader.
  public shared({ caller }) func addAllowedUser(nodeId: Principal, user: Principal) : async Result.Result<(), Text> {
      if (not signedIn(caller)) {
          return #err("Log in first");
      };
      switch (rt.registry.get(Principal.compare, caller)) {
          case (?ownedNodeId) {
              if (ownedNodeId != nodeId) {
                  return #err("Not the owner of this node");
              };
              if (not Registry.grantAllowlist(rt, caller, user)) {
                return #err("Allow-list is full");
              };
              let userNodeActor = actor(nodeId.toText()) : actor {
                  addReader : (Principal) -> async Result.Result<(), NodeError>;
              };
              try {
                if (not Lifecycle.nodeErrorOk(await userNodeActor.addReader(user))) {
                  return #err("Could not grant node access");
                };
              } catch (_) {
                return #err("Could not grant node access");
              };
              return #ok(());
          };
          case null {
              return #err("No node found for this user");
          };
      };
  };

  /// Update: add up to 50 allow-list principals and sync node readers.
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
      switch (rt.registry.get(Principal.compare, caller)) {
          case (?ownedNodeId) {
              if (ownedNodeId != nodeId) {
                  return #err("Not the owner of this node");
              };
              var added : Nat = 0;
              for (user in users.values()) {
                  if (user != caller and not Registry.isOnAllowlist(rt, caller, user)) {
                      if (not Registry.grantAllowlist(rt, caller, user)) {
                        return #err("Allow-list is full");
                      };
                      added += 1;
                  };
              };
              let userNodeActor = actor(nodeId.toText()) : actor {
                  addReaders : ([Principal]) -> async Result.Result<(), NodeError>;
                  addReader : (Principal) -> async Result.Result<(), NodeError>;
              };
              var synced = false;
              try {
                  synced := Lifecycle.nodeErrorOk(await userNodeActor.addReaders(users));
              } catch (_) {};
              if (not synced) {
                  for (user in users.values()) {
                      try {
                        if (not Lifecycle.nodeErrorOk(await userNodeActor.addReader(user))) {
                          return #err("Could not grant node access");
                        };
                      } catch (_) {
                        return #err("Could not grant node access");
                      };
                  };
              };
              return #ok(added);
          };
          case null {
              return #err("No node found for this user");
          };
      };
  };

  /// Update: remove an allow-list principal and sync the node reader.
  public shared({ caller }) func removeAllowed(allowed : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?nodeId) {
        switch (rt.accessControl.get(Principal.compare, caller)) {
          case null {
            return #err("No access control entry for this user.");
          };
          case (?allowedMap) {
            let userNodeActor = actor (nodeId.toText()) : actor {
              removeReader : (Principal) -> async Result.Result<(), NodeError>;
            };
            try {
              switch (await userNodeActor.removeReader(allowed)) {
                case (#ok(())) {};
                case (#err(_)) { return #err("Could not revoke node access") };
              };
            } catch (_) {
              return #err("Could not revoke node access");
            };
            allowedMap.remove(Principal.compare, allowed);
            return #ok(());
          };
        };
      };
      case null {
        return #err("No canister found for this user.");
      };
    };
  };

  /// Update: admin stores user_node WASM and upgrades up to 25 opted-in nodes.
  public shared({ caller }) func uploadWasmModule(wasmModuleBlob : Blob) : async Result.Result<(), Text> {
    if (not isAdmin(caller)) {
      return #err("Unauthorized");
    };
    switch (Lifecycle.storeWasm(wasmModuleBlob)) {
      case (#err(message)) { return #err(message) };
      case (#ok(())) {};
    };
    isWasmReady := false;
    wasmModule := ?wasmModuleBlob;
    isWasmReady := true;
    wasmFingerprint := Lifecycle.wasmFingerprint(wasmModuleBlob);
    _logAudit(caller, "uploadWasmModule", "WASM module updated (" # wasmModuleBlob.size().toText() # " bytes)");
    ignore await upgradeOptedInNodes(wasmModuleBlob);
    #ok(())
  };

  func upgradeOptedInNodes(wasmModuleBlob : Blob) : async Nat {
    let fingerprint = if (wasmFingerprint == "") Lifecycle.wasmFingerprint(wasmModuleBlob) else wasmFingerprint;
    let targets = Registry.pendingUpgradeTargets(rt, fingerprint);
    let batch = Nat.min(targets.size(), Lifecycle.MAX_AUTO_UPGRADE_BATCH);
    var upgraded : Nat = 0;
    var i : Nat = 0;
    while (i < batch) {
      let (owner, canisterId) = targets[i];
      switch (await Lifecycle.tryUpgradeNode(canisterId, wasmModuleBlob)) {
        case (#ok(())) {
          Registry.markNodeWasmHash(rt, owner, fingerprint);
          upgraded += 1;
        };
        case (#err(_)) {};
      };
      i += 1;
    };
    upgraded
  };

  func upgradeOwnedOrAdminNode(caller : Principal, canisterId : Principal) : async Result.Result<(), Text> {
    var allowed = isAdmin(caller);
    if (not allowed) {
      switch (Registry.ownerForPrincipal(rt, canisterId)) {
        case (?owner) { allowed := caller == owner };
        case null { return #err("No canister found for this user.") };
      };
    };
    if (not allowed) { return #err("Unauthorized") };
    switch (wasmModule) {
      case (?wasmModuleBlob) {
        switch (await Lifecycle.tryUpgradeNode(canisterId, wasmModuleBlob)) {
          case (#ok(())) {
            switch (Registry.ownerForPrincipal(rt, canisterId)) {
              case (?owner) { Registry.markNodeWasmHash(rt, owner, Lifecycle.wasmFingerprint(wasmModuleBlob)) };
              case null {};
            };
            #ok(())
          };
          case (#err(message)) { #err(message) };
        }
      };
      case null { #err("WASM module not available.") };
    }
  };

  /// Update: owner upgrades their own node to the stored WASM.
  public shared({ caller }) func upgradeCanister() : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?canisterId) { await upgradeOwnedOrAdminNode(caller, canisterId) };
      case null { #err("No canister found for this user.") };
    }
  };

  /// Update: owner or admin upgrades one node to the stored WASM.
  public shared({ caller }) func upgradeNode(canisterId : Principal) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    await upgradeOwnedOrAdminNode(caller, canisterId)
  };

  /// Update: owner opts the node into or out of auto-upgrade.
  public shared({ caller }) func setNodeAutoUpgrade(enabled : Bool) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    switch (rt.registry.get(Principal.compare, caller)) {
      case null { #err("No node for this account") };
      case (?_) {
        Registry.setAutoUpgrade(rt, caller, enabled);
        #ok(())
      };
    }
  };

  /// Query (0 cycles): the caller's auto-upgrade flag, or null if no node.
  public query({ caller }) func getNodeAutoUpgrade() : async ?Bool {
    switch (rt.registry.get(Principal.compare, caller)) {
      case (?_) { ?Registry.autoUpgradeFor(rt, caller) };
      case null { null };
    }
  };

  /// Update: admin upgrades the next batch of up to 25 opted-in nodes.
  public shared({ caller }) func upgradeAutoUpgradeNodes() : async Result.Result<Nat, Text> {
    if (not isAdmin(caller)) { return #err("Unauthorized") };
    switch (wasmModule) {
      case (?wasmModuleBlob) { #ok(await upgradeOptedInNodes(wasmModuleBlob)) };
      case null { #err("WASM module not available.") };
    }
  };

  /// Query (0 cycles): true when the username is already registered.
  public query func isUsernameTaken(name: Text) : async Bool {
    Option.isSome(Friends.lookupUsername(rt, name))
  };

  /// Query (0 cycles): principal for a username, or null.
  public query func resolveUsername(name : Text) : async ?Principal {
    Friends.lookupUsername(rt, name)
  };

  /// Update: register a username for a user, admin, or that user's node.
  public shared({ caller }) func registerUsername(name: Text, user: Principal) : async Result.Result<(), Text> {
    let callerIsUserNode = switch (rt.registry.get(Principal.compare, user)) {
      case (?nodeId) { caller == nodeId };
      case null { false };
    };
    if (caller != user and not isAdmin(caller) and not callerIsUserNode) {
      return #err("Unauthorized");
    };
    if (not Social.usernameAllowed(name)) {
      return #err("Username must be 3-32 characters");
    };
    switch (Friends.lookupUsername(rt, name)) {
      case (?owner) {
        if (owner != user) {
          return #err("Username already taken");
        };
      };
      case null {};
    };
    Friends.rememberUsername(rt, name, user);
    _logAudit(user, "registerUsername", "Registered username: " # name);
    #ok(())
  };

  /// Query (0 cycles): username for a principal, or null.
  public query func getUsername(user: Principal) : async ?Text {
    Friends.usernameFor(rt, user)
  };

  /// Query (0 cycles): true when the caller may access the owner's node.
  public query({ caller }) func callerCanAccessNode(owner : Principal) : async Bool {
    Registry.canAccessNode(rt, caller, owner)
  };

  /// Query (0 cycles): true when visitor may access owner's node. Used by user_node join.
  public query func canPrincipalAccessNode(visitor : Principal, owner : Principal) : async Bool {
    Registry.canAccessNode(rt, visitor, owner)
  };

  /// Query (0 cycles): roles on the caller's node.
  public query({ caller }) func getNodeRoles() : async [(Principal, NodeRole)] {
    Registry.nodeRolesForOwner(rt, caller)
  };

  /// Query (0 cycles): roles on a node. Manager or owner only.
  public query({ caller }) func getNodeRolesFor(owner : Principal) : async [(Principal, NodeRole)] {
    if (not Registry.canManageNode(rt, owner, caller) and caller != owner) { return [] };
    Registry.nodeRolesForOwner(rt, owner)
  };

  /// Query (0 cycles): the caller's role on the given owner's node.
  public query({ caller }) func getMyNodeRole(owner : Principal) : async NodeRole {
    Registry.roleFor(rt, owner, caller)
  };

  /// Query (0 cycles): allow-list for a node. Manager only.
  public query({ caller }) func getAllowedUsersFor(owner : Principal) : async [Principal] {
    if (not Registry.canManageNode(rt, owner, caller)) { return [] };
    Registry.allowedUsersFor(rt, owner)
  };

  /// Query (0 cycles): access mode for a node. Manager only.
  public query({ caller }) func getNodeAccessModeFor(owner : Principal) : async ?NodeAccessMode {
    if (not Registry.canManageNode(rt, owner, caller)) { return null };
    ?Registry.accessModeFor(rt, owner)
  };

  /// Query (0 cycles): title for a node. Manager only.
  public query({ caller }) func getNodeTitleFor(owner : Principal) : async ?Text {
    if (not Registry.canManageNode(rt, owner, caller)) { return null };
    rt.nodeTitles.get(Principal.compare, owner)
  };

  /// Update: manager sets access mode for an owner's node.
  public shared({ caller }) func setNodeAccessModeFor(owner : Principal, mode : NodeAccessMode) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not Registry.canManageNode(rt, owner, caller)) { return #err("Unauthorized") };
    switch (Registry.nodeIdFor(rt, owner)) {
      case null { #err("No node for this account") };
      case (?canisterId) {
        switch (await Lifecycle.syncNodePublic(canisterId, Social.isPublicMode(mode))) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            Registry.setAccessMode(rt, owner, mode);
            #ok(())
          };
        }
      };
    }
  };

  /// Update: manager sets title for an owner's node.
  public shared({ caller }) func setNodeTitleFor(owner : Principal, title : Text) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    if (not Registry.canManageNode(rt, owner, caller)) { return #err("Unauthorized") };
    if (title == "") {
      rt.nodeTitles.remove(Principal.compare, owner);
      #ok(())
    } else if (Text.size(title) > 48) {
      #err("Title must be 48 characters or fewer")
    } else {
      rt.nodeTitles.add(Principal.compare, owner, title);
      #ok(())
    }
  };

  func assignNodeRole(owner : Principal, caller : Principal, user : Principal, role : NodeRole) : async Result.Result<(), Text> {
    if (not signedIn(caller)) { return #err("Log in first") };
    let callerRole = Registry.roleFor(rt, owner, caller);
    if (not Presence.roleCanAssignRoles(callerRole)) { return #err("Unauthorized") };
    if (user == owner) { return #err("The node owner already has full control") };
    switch (role) {
      case (#owner) { return #err("Owner cannot be assigned") };
      case (_) {};
    };
    let current = Registry.roleFor(rt, owner, user);
    let roleIsAdmin = switch (role) { case (#admin) { true }; case (_) { false } };
    let currentIsAdmin = switch (current) { case (#admin) { true }; case (_) { false } };
    let touchesAdmin = roleIsAdmin or currentIsAdmin;
    if (touchesAdmin and not Presence.roleCanAssignAdmin(callerRole)) {
      return #err("Only the owner can set or remove Administrators");
    };
    switch (Registry.nodeIdFor(rt, owner)) {
      case null { #err("No node for this account") };
      case (?nodeId) {
        let roleMap = Registry.rolesFor(rt, owner);
        if (roleMap.size() >= Presence.MAX_NODE_ROLES and Option.isNull(roleMap.get(Principal.compare, user))) {
          return #err("This node has too many role assignments");
        };
        switch (role) {
          case (#user) { roleMap.remove(Principal.compare, user) };
          case (_) { roleMap.add(Principal.compare, user, role) };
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

  /// Update: owner assigns a role on their own node.
  public shared({ caller }) func setNodeRole(user : Principal, role : NodeRole) : async Result.Result<(), Text> {
    await assignNodeRole(caller, caller, user, role)
  };

  /// Update: assign a role on the given owner's node.
  public shared({ caller }) func setNodeRoleFor(owner : Principal, user : Principal, role : NodeRole) : async Result.Result<(), Text> {
    await assignNodeRole(owner, caller, user, role)
  };

  /// Update: refresh the caller's last-seen presence timestamp.
  public shared({ caller }) func recordHeartbeat() : async () {
    Discovery.recordHeartbeat(rt, caller);
  };

  /// Update: record the caller's current world for friend presence.
  public shared({ caller }) func recordPresence(world : Types.PresenceWorld) : async () {
    Discovery.recordPresence(rt, caller, world);
  };

  /// Query (0 cycles): presence rows for the caller's friends.
  public query({ caller }) func getFriendPresence() : async [FriendPresence] {
    Discovery.friendPresence(rt, caller)
  };

  /// Update: advertise or clear the caller's TreeHouse PeerJS host.
  public shared({ caller }) func recordTreehouseHost(peerId : Text, open : Bool) : async () {
    Discovery.recordTreehouseHost(rt, caller, peerId, open);
  };

  /// Query (0 cycles): open TreeHouse hosts for the caller's friends.
  public query({ caller }) func getFriendTreehouses() : async [Types.FriendTreehouse] {
    Discovery.friendTreehouses(rt, caller)
  };
};
