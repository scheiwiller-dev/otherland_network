/// In-memory Administrator maps reconstructed from the actor's stable arrays.
/// Stable variable names stay on the actor so upgrades remain compatible;
/// this module only rebuilds and snapshots the transient working set.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Iter "mo:core/Iter";
import Text "mo:core/Text";
import Int "mo:core/Int";
import Types "../common/types";
import Compare "../common/compare";

module {
  public type Runtime = {
    var registry : Map.Map<Principal, Principal>;
    var accessControl : Map.Map<Principal, Map.Map<Principal, ()>>;
    var friendLists : Map.Map<Principal, [Principal]>;
    var friendRequests : Map.Map<Principal, [Types.FriendRequest]>;
    var invitations : Map.Map<Text, Types.Invitation>;
    var nodeVisibility : Map.Map<Principal, Bool>;
    var blockedUsers : Map.Map<Principal, ()>;
    var auditLog : [Types.AuditLogEntry];
    var usernames : Map.Map<Text, Principal>;
    // Transient lowercase index so username lookup stays O(log n) instead of scanning.
    var usernamesByLower : Map.Map<Text, Text>;
    var nodeTitles : Map.Map<Principal, Text>;
    var userBlocks : Map.Map<Principal, [Principal]>;
    var nodeAccessModes : Map.Map<Principal, Types.NodeAccessMode>;
    var nodeAccessRequests : Map.Map<Principal, [Types.NodeAccessRequest]>;
    var nodeRoles : Map.Map<Principal, Map.Map<Principal, Types.NodeRole>>;
    var lastSeen : Map.Map<Principal, Int>;
    var presenceWorlds : Map.Map<Principal, Types.PresenceWorld>;
    var treehouseHosts : Map.Map<Principal, Types.TreehouseHost>;
    var autoUpgrade : Map.Map<Principal, Bool>;
    // Last successfully installed user_node Wasm fingerprint, keyed by owner.
    var nodeWasmHash : Map.Map<Principal, Text>;
    // Transient lock: one in-flight requestCanister per caller.
    var provisioning : Map.Map<Principal, ()>;
  };

  public type StableSnapshot = {
    registryEntries : [(Principal, Principal)];
    accessControlEntries : [(Principal, [(Principal, ())])];
    friendListsEntries : [(Principal, [Principal])];
    friendRequestsEntries : [(Principal, [Types.FriendRequest])];
    invitationsEntries : [(Text, Types.Invitation)];
    nodeVisibilityEntries : [(Principal, Bool)];
    blockedUsersEntries : [(Principal, ())];
    auditLogEntries : [Types.AuditLogEntry];
    usernameEntries : [(Text, Principal)];
    nodeTitleEntries : [(Principal, Text)];
    userBlocksEntries : [(Principal, [Principal])];
    nodeAccessModeEntries : [(Principal, Types.NodeAccessMode)];
    nodeAccessRequestsEntries : [(Principal, [Types.NodeAccessRequest])];
    nodeRolesEntries : [(Principal, [(Principal, Types.StoredNodeRole)])];
    lastSeenEntries : [(Principal, Int)];
    presenceWorldEntries : [(Principal, Types.PresenceWorld)];
    treehouseHostEntries : [(Principal, Types.TreehouseHost)];
    autoUpgradeEntries : [(Principal, Bool)];
    nodeWasmHashEntries : [(Principal, Text)];
  };

  func migratedRoleMap(roles : [(Principal, Types.StoredNodeRole)]) : Map.Map<Principal, Types.NodeRole> {
    let mapped = Map.empty<Principal, Types.NodeRole>();
    for ((user, stored) in roles.values()) {
      let role = Types.migrateNodeRole(stored);
      switch (role) {
        case (#user) {};
        case (#owner) {};
        case (_) { mapped.add(Compare.principalCompare, user, role) };
      };
    };
    mapped
  };

  func rebuildUsernameIndex(usernames : Map.Map<Text, Principal>) : Map.Map<Text, Text> {
    let index = Map.empty<Text, Text>();
    for ((name, _) in usernames.entries()) {
      index.add(Text.compare, name.toLower(), name);
    };
    index
  };

  public func restore(
    registryEntries : [(Principal, Principal)],
    accessControlEntries : [(Principal, [(Principal, ())])],
    friendListsEntries : [(Principal, [Principal])],
    friendRequestsEntries : [(Principal, [Types.FriendRequest])],
    invitationsEntries : [(Text, Types.Invitation)],
    nodeVisibilityEntries : [(Principal, Bool)],
    blockedUsersEntries : [(Principal, ())],
    auditLogEntries : [Types.AuditLogEntry],
    usernameEntries : [(Text, Principal)],
    nodeTitleEntries : [(Principal, Text)],
    userBlocksEntries : [(Principal, [Principal])],
    nodeAccessModeEntries : [(Principal, Types.NodeAccessMode)],
    nodeAccessRequestsEntries : [(Principal, [Types.NodeAccessRequest])],
    nodeRolesEntries : [(Principal, [(Principal, Types.StoredNodeRole)])],
    lastSeenEntries : [(Principal, Int)],
    presenceWorldEntries : [(Principal, Types.PresenceWorld)],
    treehouseHostEntries : [(Principal, Types.TreehouseHost)],
    autoUpgradeEntries : [(Principal, Bool)],
    nodeWasmHashEntries : [(Principal, Text)],
  ) : Runtime {
    let usernames = Map.fromIter<Text, Principal>(usernameEntries.values(), Text.compare);
    {
      var registry = Map.fromIter<Principal, Principal>(registryEntries.values(), Compare.principalCompare);
      var accessControl = Map.fromIter<Principal, Map.Map<Principal, ()>>(
        accessControlEntries.values().map<(Principal, [(Principal, ())]), (Principal, Map.Map<Principal, ()>)>(
          func((user, allowedList)) {
            (user, Map.fromIter<Principal, ()>(allowedList.values(), Compare.principalCompare))
          }
        ),
        Compare.principalCompare
      );
      var friendLists = Map.fromIter<Principal, [Principal]>(friendListsEntries.values(), Compare.principalCompare);
      var friendRequests = Map.fromIter<Principal, [Types.FriendRequest]>(friendRequestsEntries.values(), Compare.principalCompare);
      var invitations = Map.fromIter<Text, Types.Invitation>(invitationsEntries.values(), Text.compare);
      var nodeVisibility = Map.fromIter<Principal, Bool>(nodeVisibilityEntries.values(), Compare.principalCompare);
      var blockedUsers = Map.fromIter<Principal, ()>(blockedUsersEntries.values(), Compare.principalCompare);
      var auditLog = auditLogEntries;
      var usernames = usernames;
      var usernamesByLower = rebuildUsernameIndex(usernames);
      var nodeTitles = Map.fromIter<Principal, Text>(nodeTitleEntries.values(), Compare.principalCompare);
      var userBlocks = Map.fromIter<Principal, [Principal]>(userBlocksEntries.values(), Compare.principalCompare);
      var nodeAccessModes = Map.fromIter<Principal, Types.NodeAccessMode>(nodeAccessModeEntries.values(), Compare.principalCompare);
      var nodeAccessRequests = Map.fromIter<Principal, [Types.NodeAccessRequest]>(nodeAccessRequestsEntries.values(), Compare.principalCompare);
      var nodeRoles = Map.fromIter<Principal, Map.Map<Principal, Types.NodeRole>>(
        nodeRolesEntries.values().map<(Principal, [(Principal, Types.StoredNodeRole)]), (Principal, Map.Map<Principal, Types.NodeRole>)>(
          func((owner, roles)) {
            (owner, migratedRoleMap(roles))
          }
        ),
        Compare.principalCompare
      );
      var lastSeen = Map.fromIter<Principal, Int>(lastSeenEntries.values(), Compare.principalCompare);
      var presenceWorlds = Map.fromIter<Principal, Types.PresenceWorld>(presenceWorldEntries.values(), Compare.principalCompare);
      var treehouseHosts = Map.fromIter<Principal, Types.TreehouseHost>(treehouseHostEntries.values(), Compare.principalCompare);
      var autoUpgrade = Map.fromIter<Principal, Bool>(autoUpgradeEntries.values(), Compare.principalCompare);
      var nodeWasmHash = Map.fromIter<Principal, Text>(nodeWasmHashEntries.values(), Compare.principalCompare);
      var provisioning = Map.empty<Principal, ()>();
    }
  };

  public func snapshot(rt : Runtime) : StableSnapshot {
    {
      registryEntries = rt.registry.entries().toArray();
      accessControlEntries = Iter.toArray(
        rt.accessControl.entries().map<(Principal, Map.Map<Principal, ()>), (Principal, [(Principal, ())])>(
          func((user, allowedMap)) {
            (user, allowedMap.entries().toArray())
          }
        )
      );
      friendListsEntries = rt.friendLists.entries().toArray();
      friendRequestsEntries = rt.friendRequests.entries().toArray();
      invitationsEntries = rt.invitations.entries().toArray();
      nodeVisibilityEntries = rt.nodeVisibility.entries().toArray();
      blockedUsersEntries = Iter.toArray(
        rt.blockedUsers.keys().map<Principal, (Principal, ())>(func(p : Principal) : (Principal, ()) {
          (p, ())
        })
      );
      auditLogEntries = rt.auditLog;
      usernameEntries = rt.usernames.entries().toArray();
      nodeTitleEntries = rt.nodeTitles.entries().toArray();
      userBlocksEntries = rt.userBlocks.entries().toArray();
      nodeAccessModeEntries = rt.nodeAccessModes.entries().toArray();
      nodeAccessRequestsEntries = rt.nodeAccessRequests.entries().toArray();
      nodeRolesEntries = Iter.toArray(
        rt.nodeRoles.entries().map<(Principal, Map.Map<Principal, Types.NodeRole>), (Principal, [(Principal, Types.StoredNodeRole)])>(
          func((owner, roleMap)) {
            (owner, Iter.toArray(
              roleMap.entries().map<(Principal, Types.NodeRole), (Principal, Types.StoredNodeRole)>(
                func((user, role)) { (user, Types.storeNodeRole(role)) }
              )
            ))
          }
        )
      );
      lastSeenEntries = rt.lastSeen.entries().toArray();
      presenceWorldEntries = rt.presenceWorlds.entries().toArray();
      treehouseHostEntries = rt.treehouseHosts.entries().toArray();
      autoUpgradeEntries = rt.autoUpgrade.entries().toArray();
      nodeWasmHashEntries = rt.nodeWasmHash.entries().toArray();
    }
  };
};
