import Test "mo:test";
import Principal "mo:core/Principal";
import Text "mo:core/Text";
import Int "mo:core/Int";
import Map "mo:core/Map";
import Types "../src/otherland_network/common/types";
import Social "../src/otherland_network/common/social";
import Presence "../src/otherland_network/common/presence";
import OpenDirectory "../src/otherland_network/common/openDirectory";
import Identity "../src/otherland_network/common/identity";
import Paging "../src/otherland_network/common/paging";
import Registry "../src/otherland_network/administrator/registry";
import Runtime "../src/otherland_network/administrator/runtime";
import Lifecycle "../src/otherland_network/administrator/lifecycle";
import Blob "mo:core/Blob";

Test.suite("Administrator Canister Tests", func() {

  Test.test("Types - should define Position type", func() {
    let position : Types.Position = (1.0, 2.0, 3.0);
    assert true;
  });

  Test.test("Types - should define Size type", func() {
    let size : Types.Size = (10.0, 20.0, 30.0);
    assert true;
  });

  Test.test("Types - should define Scale type", func() {
    let scale : Types.Scale = (0.5, 0.5, 0.5);
    assert true;
  });

  Test.test("Types - should create KhetMetadata", func() {
    let khet : Types.KhetMetadata = {
      khetId = "test-khet";
      khetType = "scene-object";
      gltfDataSize = 1024;
      gltfDataRef = null;
      position = (0.0, 0.0, 0.0);
      originalSize = (1.0, 1.0, 1.0);
      scale = (1.0, 1.0, 1.0);
      rotation = null;
      textures = null;
      animations = null;
      code = null;
      hash = "test-hash";
    };
    assert (khet.khetId == "test-khet");
  });

  Test.test("Types - should create NodeStatus", func() {
    let status : Types.NodeStatus = {
      canisterId = Principal.fromText("aaaaa-aa");
      isPublic = true;
      cycles = 1000000;
    };
    assert (status.isPublic == true);
  });

  Test.test("Types - should create NodeAccessRequest and access modes", func() {
    let request : Types.NodeAccessRequest = {
      from = Principal.fromText("aaaaa-aa");
      owner = Principal.fromText("2vxsx-fae");
      timestamp = 1;
    };
    let publicMode : Types.NodeAccessMode = #public_;
    let friendsMode : Types.NodeAccessMode = #friends;
    let allowlistMode : Types.NodeAccessMode = #allowlist;
    assert (request.owner == Principal.fromText("2vxsx-fae"));
    assert (Social.isPublicMode(publicMode));
    assert (not Social.isPublicMode(friendsMode));
    assert (Social.accessModeLabel(allowlistMode) == "allowlist");
  });

  Test.test("Social - username matching is case-insensitive", func() {
    assert (Social.usernamesMatch("Ada", "ada"));
    assert (Social.normalizeUsername("OtherLand") == "otherland");
    assert (not Social.usernamesMatch("Ada", "Bob"));
  });

  Test.test("Social - public visibility maps to access modes", func() {
    assert (Social.isPublicMode(Social.accessModeFromPublic(true)));
    assert (not Social.isPublicMode(Social.accessModeFromPublic(false)));
    assert (Social.accessModeLabel(Social.accessModeFromPublic(false)) == "allowlist");
  });

  Test.test("Social - invite helpers keep legacy tokens and bound active links", func() {
    assert (Social.MAX_ACTIVE_INVITES == 10);
    assert (Social.looksLikeLegacyInviteToken("3-1730000000000000000"));
    assert (not Social.looksLikeLegacyInviteToken("a1b2c3d4e5"));
    assert (Social.INVITE_TTL_NS == 604_800_000_000_000);
  });

  Test.test("Social - access request collections stay bounded", func() {
    assert (Social.MAX_ACCESS_REQUESTS_PER_OWNER == 50);
    assert (Social.MAX_OUTGOING_ACCESS_REQUESTS == 20);
  });

  Test.test("Social - audit log pagination returns newest entries first", func() {
    let user = Principal.fromText("aaaaa-aa");
    let entries : [Types.AuditLogEntry] = [
      { timestamp = 1; user; action = "one"; details = "first" },
      { timestamp = 2; user; action = "two"; details = "second" },
      { timestamp = 3; user; action = "three"; details = "third" },
    ];
    let page = Social.pageAuditLog(entries, 0, 2);
    assert (page.size() == 2);
    assert (page[0].action == "three");
    assert (page[1].action == "two");
    let next = Social.pageAuditLog(entries, 2, 2);
    assert (next.size() == 1);
    assert (next[0].action == "one");
    assert (Social.pageAuditLog(entries, 9, 2).size() == 0);
    assert (Social.clampAuditLimit(0) == Social.MAX_AUDIT_PAGE);
  });

  Test.test("Presence - heartbeat windows classify online, away, and offline", func() {
    let now : Int = 1_000_000_000_000_000;
    assert (Presence.presenceStatus(0, now) == #offline);
    assert (Presence.presenceStatus(now - 60_000_000_000, now) == #online);
    assert (Presence.presenceStatus(now - 300_000_000_000, now) == #away);
    assert (Presence.presenceStatus(now - 1_000_000_000_000, now) == #offline);
    assert (Presence.sharePresenceWorld(true, true));
    assert (not Presence.sharePresenceWorld(true, false));
    assert (Presence.sharePresenceWorld(false, false));
  });

  Test.test("Presence - prune drops stale timestamps and stays bounded", func() {
    let now : Int = Presence.PRESENCE_TTL_NS + 10;
    let fresh = Principal.fromText("aaaaa-aa");
    let stale = Principal.fromText("2vxsx-fae");
    let pruned = Presence.prunePresence([(fresh, now - 5), (stale, 0)], now);
    assert (pruned.size() == 1);
    assert (pruned[0].0 == fresh);
    assert (Presence.MAX_PRESENCE_ENTRIES == 4096);
    assert (Presence.PRESENCE_PRUNE_WATERMARK == 256);
  });

  Test.test("Social - expired invites are pruned and allow batches stay bounded", func() {
    let inviter = Principal.fromText("aaaaa-aa");
    let now : Int = 100;
    let kept = Social.pruneExpiredInvites([
      ("fresh", { inviter; expiration = 150 }),
      ("stale", { inviter; expiration = 50 }),
    ], now);
    assert (kept.size() == 1);
    assert (kept[0].0 == "fresh");
    assert (Social.MAX_ALLOW_BATCH == 50);
    assert (Social.MAX_FRIEND_REQUESTS_PER_USER == 50);
  });

  Test.test("Presence - node roles map to the 5-tier hierarchy", func() {
    assert (Presence.roleLabel(#owner) == "owner");
    assert (Presence.roleLabel(#admin) == "admin");
    assert (Presence.roleLabel(#user) == "user");
    assert (Presence.roleLabel(#guest) == "guest");
    assert (Presence.roleCanBuild(#owner));
    assert (Presence.roleCanBuild(#admin));
    assert (Presence.roleCanBuild(#builder));
    assert (not Presence.roleCanBuild(#user));
    assert (not Presence.roleCanBuild(#guest));
    assert (Presence.roleCanModerate(#owner));
    assert (Presence.roleCanModerate(#admin));
    assert (not Presence.roleCanModerate(#builder));
    assert (Presence.roleCanAssignAdmin(#owner));
    assert (not Presence.roleCanAssignAdmin(#admin));
    assert (Presence.roleCanInteract(#user));
    assert (not Presence.roleCanInteract(#guest));
    assert (Types.migrateNodeRole(#visitor) == #user);
    assert (Types.migrateNodeRole(#moderator) == #admin);
    assert (Types.migrateNodeRole(#builder) == #builder);
  });

  Test.test("Presence - world lifecycle blocks live joins while ejecting or editing", func() {
    let live = Types.defaultWorldLifecycle();
    let ejecting : Types.WorldLifecycle = { phase = #ejecting; ejectAt = 100 };
    let editing : Types.WorldLifecycle = { phase = #editing; ejectAt = 0 };
    assert (Presence.worldAllowsLiveJoin(live, 0));
    assert (not Presence.worldAllowsLiveJoin(ejecting, 50));
    assert (not Presence.worldAllowsLiveJoin(editing, 50));
    assert (Presence.ejectGraceAllowed(Presence.MIN_EJECT_GRACE_NS));
    assert (Presence.ejectGraceAllowed(Presence.MAX_EJECT_GRACE_NS));
    assert (not Presence.ejectGraceAllowed(1));
    let settled = Presence.settledWorldLifecycle(ejecting, 100, 2);
    assert (settled.phase == #editing);
    let emptied = Presence.settledWorldLifecycle(ejecting, 10, 0);
    assert (emptied.phase == #editing);
  });

  Test.test("Open Directory Standard - Otherland metadata uses query-friendly defaults", func() {
    let info = OpenDirectory.otherlandDirectoryInfo();
    assert (info.name == "Otherland");
    assert (info.protocolVersion == OpenDirectory.PROTOCOL_VERSION);
    assert (info.capabilities.provisioning);
    assert (info.capabilities.wasmRegistry);
    assert (info.capabilities.adminManagement);
    let minimal = OpenDirectory.minimalCapabilities();
    assert (not minimal.provisioning);
    assert (not minimal.wasmRegistry);
    assert (not minimal.adminManagement);
  });

  Test.test("Principal operations - should work with principals", func() {
    let p1 = Principal.fromText("aaaaa-aa");
    let p2 = Principal.fromText("aaaaa-aa");
    assert (Principal.equal(p1, p2));
  });

  Test.test("Identity - short usernames are not parsed as principals", func() {
    assert (not Identity.looksLikePrincipalText("Bob"));
    assert (not Identity.looksLikePrincipalText("Alice"));
    assert (Identity.principalFromTextSafe("Bob") == null);
    assert (Identity.principalFromTextSafe("Alice") == null);
    switch (Identity.principalFromTextSafe("aaaaa-aa")) {
      case (?principal) { assert (Principal.toText(principal) == "aaaaa-aa") };
      case null { assert false };
    };
    switch (Identity.principalFromTextSafe("2vxsx-fae")) {
      case (?principal) { assert (Principal.toText(principal) == "2vxsx-fae") };
      case null { assert false };
    };
  });

  Test.test("Identity - friend and node lookup prefer a registered username", func() {
    // sendFriendRequest / requestNodeAccess resolve "Bob" through the username map
    // before any principal parse, so a short name never traps.
    assert (Identity.principalFromTextSafe("Bob") == null);
    assert (Social.usernamesMatch("Bob", "bob"));
  });

  Test.test("Social - identifier, username, wasm, and friend caps stay bounded", func() {
    assert (Social.identifierAllowed("Ada"));
    assert (not Social.identifierAllowed(""));
    assert (Social.usernameAllowed("Ada"));
    assert (not Social.usernameAllowed("Al"));
    assert (Social.wasmModuleAllowed(16));
    assert (not Social.wasmModuleAllowed(0));
    assert (not Social.wasmModuleAllowed(Social.MAX_WASM_BYTES + 1));
    assert (Social.MAX_FRIENDS == 200);
    assert (Social.MAX_PERSONAL_BLOCKS == 200);
    assert (Social.inviteTokenAllowed("abc"));
    assert (not Social.inviteTokenAllowed(""));
  });

  Test.test("Types - presence titles and finite world coordinates stay bounded", func() {
    let world : Types.PresenceWorld = {
      kind = #treehouse;
      nodeId = null;
      owner = null;
      title = "TreeHouse";
    };
    assert (Types.presenceWorldAllowed(world));
    var longTitle = "";
    var i = 0;
    while (i < 81) {
      longTitle #= "x";
      i += 1;
    };
    assert (not Types.presenceWorldAllowed({ world with title = longTitle }));
    assert (Types.positionAllowed((1.0, 2.0, 3.0)));
    assert (not Types.positionAllowed((1_000_001.0, 0.0, 0.0)));
  });

  Test.test("directory pages default to 20 rows and clamp at 50", func() {
    assert (Paging.DEFAULT_PAGE == 20);
    assert (Paging.MAX_PAGE == 50);
    assert (Paging.clampLimit(0) == 20);
    assert (Paging.clampLimit(80) == 50);
    let items = [1, 2, 3, 4, 5];
    let page = Paging.page(items, 0, 2);
    assert (page.items.size() == 2);
    assert (page.total == 5);
    assert (page.hasMore);
    let last = Paging.page(items, 4, 2);
    assert (last.items.size() == 1);
    assert (not last.hasMore);
  });

  Test.test("accessible details stay a 0-cycle listing and auto-upgrade defaults off", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let canister = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    let rt = Runtime.restore([], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []);
    rt.registry.add(Principal.compare, owner, canister);
    Registry.setAccessMode(rt, owner, #public_);
    let page = Registry.accessibleCanisterDetailsPage(rt, visitor, 0, 20);
    assert (page.total == 1);
    assert (page.items.size() == 1);
    switch (page.items[0].cycles) {
      case null { assert true };
      case (?_) { assert false };
    };
    assert (not page.items[0].autoUpgrade);
    assert (not Registry.autoUpgradeFor(rt, owner));
    Registry.setAutoUpgrade(rt, owner, true);
    assert (Registry.autoUpgradeFor(rt, owner));
    assert (Registry.optedInUpgradeTargets(rt).size() == 1);
    let listed = Registry.listVisibleNodesPage(rt, visitor, 0, 0);
    assert (listed.limit == 20);
    let accessible = Registry.accessibleCanistersPage(rt, visitor, 0, 100);
    assert (accessible.limit == 50);
  });

  Test.test("own-node cycle lookup is limited to the caller registry row", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let other = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let canister = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    let rt = Runtime.restore([], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []);
    rt.registry.add(Principal.compare, owner, canister);
    switch (Registry.nodeIdFor(rt, owner)) {
      case (?id) { assert (id == canister) };
      case null { assert false };
    };
    assert (Registry.nodeIdFor(rt, other) == null);
  });

  Test.test("Open Directory Standard protocol version includes paginated listing", func() {
    assert (OpenDirectory.PROTOCOL_VERSION == "1.1.0");
  });

  Test.test("auto-upgrade batches skip nodes already on the published Wasm hash", func() {
    let rt = Runtime.restore([], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []);
    let ownerA = Principal.fromText("aaaaa-aa");
    let ownerB = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let nodeA = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    let nodeB = Principal.fromText("r7inp-6aaaa-aaaaa-aaabq-cai");
    rt.registry.add(Principal.compare, ownerA, nodeA);
    rt.registry.add(Principal.compare, ownerB, nodeB);
    Registry.setAutoUpgrade(rt, ownerA, true);
    Registry.setAutoUpgrade(rt, ownerB, true);
    let hash = Lifecycle.wasmFingerprint(Blob.fromArray([1, 2, 3, 4]));
    let other = Lifecycle.wasmFingerprint(Blob.fromArray([9, 9, 9]));
    assert (hash != other);
    assert (Registry.pendingUpgradeTargets(rt, hash).size() == 2);
    Registry.markNodeWasmHash(rt, ownerA, hash);
    let pending = Registry.pendingUpgradeTargets(rt, hash);
    assert (pending.size() == 1);
    assert (pending[0].0 == ownerB);
    Registry.markNodeWasmHash(rt, ownerB, hash);
    assert (Registry.pendingUpgradeTargets(rt, hash).size() == 0);
    // A newly published Wasm fingerprint makes every opted-in node pending again.
    assert (Registry.pendingUpgradeTargets(rt, other).size() == 2);
  });

  Test.test("reader and public-sync helpers reject #err Results", func() {
    assert (Lifecycle.nodeErrorOk(#ok(())));
    assert (not Lifecycle.nodeErrorOk(#err(#limitReached)));
    assert (not Lifecycle.nodeErrorOk(#err(#unauthorized)));
    assert (Lifecycle.publicSyncMessage() == "Could not sync node visibility");
    assert (Lifecycle.MAX_AUTO_UPGRADE_BATCH == 25);
  });

  Test.test("Text operations - should handle text", func() {
    let greeting = "Hello Otherland!";
    assert (Text.size(greeting) > 0);
  });

});
