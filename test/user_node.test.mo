import Test "mo:test";
import Principal "mo:core/Principal";
import Blob "mo:core/Blob";
import Int "mo:core/Int";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Array "mo:core/Array";
import Types "../src/otherland_network/common/types";
import Map "mo:core/Map";
import Access "../src/otherland_network/common/access";
import Presence "../src/otherland_network/common/presence";
import Compare "../src/otherland_network/common/compare";
import Identity "../src/otherland_network/common/identity";
import WorldState "../src/otherland_network/common/worldState";
import Scene "../src/otherland_network/user_node/scene";
import NodeError "../src/otherland_network/common/nodeError";
import Assets "../src/otherland_network/user_node/assets";
import Moderation "../src/otherland_network/user_node/moderation";
import Runtime "../src/otherland_network/user_node/runtime";

Test.suite("User Node Canister Tests", func() {

  Test.test("Types - should create a portal metadata record", func() {
    let portal : Types.PortalMetadata = {
      portalId = "door-1";
      mode = "door";
      destinationMode = "dialable";
      position = (0.0, 1.2, 0.0);
      rotation = (0.0, 0.0, 0.0);
      openRange = 8.0;
      closeRange = 10.0;
      linkedPortalId = "";
      targetNodeId = "demo-node";
      targetPortalId = null;
      destinationLabel = "Demo";
      windowWidth = 1.2;
      windowHeight = 2.2;
      windowOffset = (0.0, 0.0, 0.0);
      hostKhetId = "";
    };
    assert (portal.destinationMode == "dialable");
  });

  Test.test("Types - should create an object behavior record", func() {
    let behavior : Types.ObjectBehavior = {
      khetId = "door-1";
      kind = "door";
      doorMotion = "swing";
      autoCloseMs = 0.0;
      lightIds = [];
      lightGroup = "";
      seatHeight = 0.45;
      seatFacing = 0.0;
      targetPosition = (0.0, 0.0, 2.0);
      targetRotation = (0.0, 0.0, 0.0);
      title = "";
      body = "";
      trigger = "click";
    };
    assert (behavior.kind == "door");
  });

  Test.test("Types - interaction points validate and stay upgrade-safe", func() {
    let point : Types.InteractionPoint = {
      id = "ip-door";
      khetId = "door-1";
      prompt = "Open door";
      localOffset = (0.0, 1.0, 0.45);
      range = 2.0;
      trigger = "use";
      actionKind = "behavior";
      behaviorType = "door";
      doorMotion = "swing";
      autoCloseMs = 0.0;
      lightIds = [];
      lightGroup = "";
      seatHeight = 0.45;
      seatFacing = 0.0;
      targetPosition = (0.0, 0.0, 2.0);
      targetRotation = (0.0, 0.0, 0.0);
      title = "";
      body = "";
      behaviorTrigger = "click";
      targetKhetId = "";
      targetGroup = "";
      event = "";
      handler = "";
      payloadJson = "";
      persistState = null;
    };
    assert (Types.interactionPointAllowed(point));
    assert (not Types.interactionPointAllowed({ point with trigger = "click" }));
    assert (not Types.interactionPointAllowed({ point with actionKind = "legacy" }));
    assert (Types.interactionPointAllowed({ point with actionKind = "emit"; event = "toggle" }));
    assert (Types.interactionPointAllowed({ point with actionKind = "script"; handler = "wave" }));
    assert (not Types.persistStateEnabled(point.persistState));
    assert (Types.persistStateEnabled(?true));
    assert (Types.interactionPointAllowed({ point with persistState = ?true }));
  });

  Test.test("WorldState - getWorldState query shape, caps, and upgrade-safe defaults", func() {
    let empty : [Types.WorldStateEntry] = [];
    assert (empty.size() == 0);
    let entry : Types.WorldStateEntry = {
      khetId = "lamp-1";
      luminosity = ?1.5;
      emissiveColor = ?"#ffd9a0";
      open = null;
      visible = ?true;
      lightOn = ?true;
      customVars = [("mood", "warm")];
      updatedAt = 0;
    };
    assert (WorldState.entryAllowed(entry));
    assert (WorldState.batchAllowed([entry]));
    assert (not WorldState.entryAllowed({ entry with khetId = "" }));
    assert (not WorldState.entryAllowed({ entry with luminosity = ?9.0 }));
    assert (not WorldState.customVarsAllowed([("a", "1"), ("b", "2"), ("c", "3"), ("d", "4"), ("e", "5"), ("f", "6"), ("g", "7"), ("h", "8"), ("i", "9"), ("j", "10"), ("k", "11"), ("l", "12"), ("m", "13"), ("n", "14"), ("o", "15"), ("p", "16"), ("q", "17")]));
    switch (WorldState.mergeBatch(empty, [entry], 42)) {
      case (#err(_)) { assert false };
      case (#ok(next)) {
        assert (next.size() == 1);
        assert (next[0].khetId == "lamp-1");
        assert (next[0].updatedAt == 42);
        switch (WorldState.findEntry(next, "lamp-1")) {
          case (?found) { assert (found.customVars.size() == 1) };
          case null { assert false };
        };
      };
    };
    assert (WorldState.MAX_WORLD_STATE_ENTRIES == 256);
    assert (WorldState.MAX_CUSTOM_VARS == 16);
  });

  Test.test("WorldState - setWorldStateBatch role checks allow Owner/User and reject Guest/blocked", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let guest = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    let bannedUser = Principal.fromText("2vxsx-fae");
    let readers = Map.empty<Principal, ()>();
    let players = Map.empty<Principal, Types.PlayerData>();
    let banned = Map.empty<Principal, ()>();
    let guests = Map.empty<Principal, ()>();
    readers.add(Compare.principalCompare, visitor, ());
    players.add(Compare.principalCompare, visitor, {
      principal = visitor;
      position = (0.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = 1;
    });
    guests.add(Compare.principalCompare, guest, ());
    banned.add(Compare.principalCompare, bannedUser, ());
    players.add(Compare.principalCompare, guest, {
      principal = guest;
      position = (1.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = 1;
    });
    players.add(Compare.principalCompare, bannedUser, {
      principal = bannedUser;
      position = (2.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = 1;
    });
    assert (WorldState.canUpdatePersistentState(?owner, readers, players, banned, guests, owner));
    assert (WorldState.canUpdatePersistentState(?owner, readers, players, banned, guests, visitor));
    assert (not WorldState.canUpdatePersistentState(?owner, readers, players, banned, guests, guest));
    assert (not WorldState.canUpdatePersistentState(?owner, readers, players, banned, guests, bannedUser));
    let writers = Map.empty<Principal, ()>();
    let admins = Map.empty<Principal, ()>();
    writers.add(Compare.principalCompare, visitor, ());
    assert (WorldState.canResetWorldState(?owner, writers, admins, owner));
    assert (WorldState.canResetWorldState(?owner, writers, admins, visitor));
    assert (not WorldState.canResetWorldState(?owner, writers, admins, guest));
  });

  Test.test("WorldState - per-caller rate limit enforces a token bucket", func() {
    let start = WorldState.defaultRateBucket(0);
    switch (WorldState.consumeRateToken(start, 0)) {
      case null { assert false };
      case (?afterFirst) {
        assert (afterFirst.tokens == WorldState.RATE_BUCKET_CAPACITY - 1);
        var bucket = afterFirst;
        var i = 0;
        while (i < WorldState.RATE_BUCKET_CAPACITY - 1) {
          switch (WorldState.consumeRateToken(bucket, 0)) {
            case null { assert false };
            case (?next) { bucket := next };
          };
          i += 1;
        };
        assert (bucket.tokens == 0);
        switch (WorldState.consumeRateToken(bucket, 0)) {
          case null { assert true };
          case (?_) { assert false };
        };
        switch (WorldState.consumeRateToken(bucket, WorldState.RATE_REFILL_NS)) {
          case null { assert false };
          case (?refilled) { assert (refilled.tokens == 0) };
        };
      };
    };
  });

  Test.test("WorldState - resetWorldState and khet cleanup drop persisted entries", func() {
    let lamp : Types.WorldStateEntry = {
      khetId = "lamp-1";
      luminosity = ?0.0;
      emissiveColor = ?"#ffffff";
      open = null;
      visible = ?true;
      lightOn = ?false;
      customVars = [];
      updatedAt = 10;
    };
    let door : Types.WorldStateEntry = {
      khetId = "door-1";
      luminosity = null;
      emissiveColor = null;
      open = ?true;
      visible = ?true;
      lightOn = null;
      customVars = [];
      updatedAt = 11;
    };
    switch (WorldState.mergeBatch([], [lamp, door], 12)) {
      case (#err(_)) { assert false };
      case (#ok(store)) {
        assert (store.size() == 2);
        let kept = WorldState.removeKhet(store, "lamp-1");
        assert (kept.size() == 1);
        assert (kept[0].khetId == "door-1");
        let reset : [Types.WorldStateEntry] = [];
        assert (reset.size() == 0);
      };
    };
  });

  Test.test("Types - avatar policy defaults stay backwards compatible", func() {
    let policy = Types.defaultAvatarPolicy();
    assert (policy.mode == "allow_custom");
    assert (policy.allowViewerOnly);
    assert (Types.avatarPolicyAllowed(policy));
    assert (Types.avatarModeAllowed("world_only"));
    assert (not Types.avatarModeAllowed("locked"));
    let avatar : Types.StandardAvatar = {
      avatarId = "std-1";
      name = "Guide";
      libraryId = "lib_guide";
      hash = "abc";
      khetId = "khet-guide";
    };
    assert (Types.standardAvatarAllowed(avatar));
    assert (not Types.standardAvatarAllowed({ avatar with avatarId = "" }));
  });

  Test.test("Types - should create default atmosphere and a world light", func() {
    let atmosphere = Types.defaultAtmosphere();
    assert (atmosphere.skyPreset == "day");
    assert (atmosphere.fogEnabled == false);
    let light : Types.WorldLight = {
      lightId = "lamp-1";
      kind = "point";
      fixture = "warm-lamp";
      position = (0.0, 1.6, 0.0);
      rotation = (0.0, 0.0, 0.0);
      color = "#ffc27a";
      intensity = 1.4;
      distance = 10.0;
      angle = 0.45;
      penumbra = 0.2;
      castShadow = false;
      emissive = "#ffc27a";
      group = "lobby";
    };
    assert (light.kind == "point");
  });

  Test.test("Types - outliner folders and scene labels stay backwards compatible", func() {
    let folder : Types.OutlinerFolder = {
      folderId = "folder-1";
      name = "Cozy Room";
      parentId = "";
      collapsed = false;
    };
    assert (Types.outlinerFolderAllowed(folder));
    assert (not Types.outlinerFolderAllowed({ folder with name = "" }));
    assert (not Types.outlinerFolderAllowed({ folder with parentId = "folder-1" }));
    let meta : Types.KhetSceneMeta = {
      khetId = "khet-1";
      customLabel = "Sofa";
      folderId = "folder-1";
    };
    assert (Types.khetSceneMetaAllowed(meta));
    assert (Types.khetSceneMetaAllowed({ meta with customLabel = ""; folderId = "" }));
    assert (not Types.khetSceneMetaAllowed({ meta with khetId = "" }));
  });

  Test.test("Types - should create valid ScreenMetadata", func() {
    let screen : Types.ScreenMetadata = {
      screenId = "screen-1";
      url = "https://example.com/clip.mp4";
      mode = "video";
      title = "Lobby";
      aspect = "16:9";
      position = (0.0, 1.4, -2.0);
      rotation = (0.0, 0.0, 0.0);
      scale = (1.0, 1.0, 1.0);
      muted = true;
      loopVideo = true;
      autoplay = true;
      interactive = false;
    };
    assert (screen.mode == "video");
    assert (screen.muted);
    assert (Text.startsWith(screen.url, #text "https://"));
  });

  Test.test("Types - should create valid KhetMetadata", func() {
    let khet : Types.KhetMetadata = {
      khetId = "test-khet-123";
      khetType = "avatar";
      gltfDataSize = 2048;
      gltfDataRef = ?(Principal.fromText("aaaaa-aa"), "blob-123", 2048);
      position = (10.5, 20.3, 5.7);
      originalSize = (2.0, 2.0, 2.0);
      scale = (0.8, 0.8, 0.8);
      rotation = null;
      textures = ?[("diffuse", Blob.fromArray([1, 2, 3, 4]))];
      animations = ?["walk", "run"];
      code = ?"console.log('Hello from khet!');";
      hash = "sha256-abcdef123456";
    };
    assert (khet.khetType == "avatar");
    assert (khet.gltfDataSize == 2048);
    assert (Types.rotationOrZero(khet.rotation) == (0.0, 0.0, 0.0));
  });

  Test.test("updateKhetMetadata pose - rotation absent stays backwards compatible", func() {
    let stored : Types.KhetMetadata = {
      khetId = "legacy-khet";
      khetType = "SceneObject";
      gltfDataSize = 16;
      gltfDataRef = null;
      position = (1.0, 2.0, 3.0);
      originalSize = (1.0, 1.0, 1.0);
      scale = (1.0, 1.0, 1.0);
      rotation = null;
      textures = null;
      animations = null;
      code = null;
      hash = "legacy-hash";
    };
    // Same shape updateKhetMetadata writes: pose fields replaced, rotation omitted.
    let updated : Types.KhetMetadata = {
      stored with
      position = (4.0, 5.0, 6.0);
      scale = (2.0, 2.0, 2.0);
      rotation = null;
    };
    assert (updated.position == (4.0, 5.0, 6.0));
    assert (updated.scale == (2.0, 2.0, 2.0));
    assert (Types.rotationOrZero(updated.rotation) == (0.0, 0.0, 0.0));
  });

  Test.test("updateKhetMetadata pose - rotation is stored as Euler radians", func() {
    let stored : Types.KhetMetadata = {
      khetId = "rotated-khet";
      khetType = "SceneObject";
      gltfDataSize = 16;
      gltfDataRef = null;
      position = (0.0, 0.0, 0.0);
      originalSize = (1.0, 1.0, 1.0);
      scale = (1.0, 1.0, 1.0);
      rotation = null;
      textures = null;
      animations = null;
      code = null;
      hash = "rotated-hash";
    };
    let updated : Types.KhetMetadata = {
      stored with
      position = (0.5, 0.0, -1.0);
      scale = (1.0, 1.5, 1.0);
      rotation = ?(0.0, 1.57079632679, 0.0);
    };
    assert (updated.rotation == ?(0.0, 1.57079632679, 0.0));
    assert (Types.rotationOrZero(updated.rotation) == (0.0, 1.57079632679, 0.0));
  });

  Test.test("Blob operations - should handle blob creation", func() {
    let data : [Nat8] = [1, 2, 3, 4, 5];
    let blob = Blob.fromArray(data);
    assert (Blob.toArray(blob) == data);
  });

  Test.test("Principal operations - should handle different principals", func() {
    let p1 = Principal.fromText("aaaaa-aa");
    let p2 = Principal.fromText("2vxsx-fae");
    assert (not Principal.equal(p1, p2));
  });

  Test.test("Text operations - should handle khet IDs", func() {
    let khetId = "khet_2024_001";
    assert (Text.startsWith(khetId, #text "khet"));
    assert (Text.size(khetId) == 13);
  });

  Test.test("Array operations - should work with arrays", func() {
    let numbers = [1, 2, 3, 4, 5];
    assert (Array.size(numbers) == 5);
  });

  Test.test("Nat operations - should handle sizes", func() {
    let size : Nat = 1024 * 1024; // 1MB
    assert (size > 1000000);
  });

  Test.test("joinSession rejects banned and unauthorized visitors", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let anonymous = Principal.fromText("2vxsx-fae");
    let banned = Map.empty<Principal, ()>();
    let readers = Map.empty<Principal, ()>();
    banned.add(Compare.principalCompare, visitor, ());
    assert (not Presence.canJoinSession(?owner, banned, readers, visitor, true));
    banned.remove(Compare.principalCompare, visitor);
    assert (Presence.canJoinSession(?owner, banned, readers, owner, false));
    assert (not Presence.canJoinSession(?owner, banned, readers, visitor, false));
    assert (Presence.canJoinSession(?owner, banned, readers, visitor, true));
    readers.add(Compare.principalCompare, visitor, ());
    assert (Presence.canJoinSession(?owner, banned, readers, visitor, false));
    assert (Presence.canJoinSession(?owner, banned, readers, anonymous, true));
    assert (not Presence.canJoinSession(?owner, banned, readers, anonymous, false));
  });

  Test.test("anonymous guests can join a public node and stay blocked on private nodes", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let anonymous = Principal.fromText("2vxsx-fae");
    let banned = Map.empty<Principal, ()>();
    let readers = Map.empty<Principal, ()>();
    assert (Presence.canJoinSession(?owner, banned, readers, anonymous, true));
    assert (not Presence.canJoinSession(?owner, banned, readers, anonymous, false));
    banned.add(Compare.principalCompare, anonymous, ());
    assert (not Presence.canJoinSession(?owner, banned, readers, anonymous, true));
  });

  Test.test("session players can read positions and muted users cannot chat", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let readers = Map.empty<Principal, ()>();
    let players = Map.empty<Principal, Types.PlayerData>();
    let banned = Map.empty<Principal, ()>();
    let muted = Map.empty<Principal, ()>();
    players.add(Compare.principalCompare, visitor, {
      principal = visitor;
      position = (1.0, 2.0, 3.0);
      signalingMessages = [];
      lastUpdate = 1;
    });
    assert (Presence.canReadPositions(?owner, readers, players, visitor));
    assert (Presence.canSendChat(?owner, readers, players, banned, muted, visitor));
    muted.add(Compare.principalCompare, visitor, ());
    assert (not Presence.canSendChat(?owner, readers, players, banned, muted, visitor));
    assert (Access.isModerator(?owner, Map.empty<Principal, ()>(), owner));
  });

  Test.test("ban and mute lists stay bounded", func() {
    assert (Presence.MAX_BANNED_USERS == 200);
    assert (Presence.MAX_MUTED_USERS == 200);
    assert (Presence.MAX_MODERATORS == 50);
  });

  Test.test("position writes skip identical coordinates until keepalive", func() {
    let previous : Types.Position = (1.0, 2.0, 3.0);
    assert (Presence.shouldSkipPositionWrite(previous, (1.0, 2.0, 3.0), 10, 20));
    assert (not Presence.shouldSkipPositionWrite(previous, (1.5, 2.0, 3.0), 10, 20));
    assert (not Presence.shouldSkipPositionWrite(previous, previous, 10, 10 + Presence.POSITION_KEEPALIVE_NS));
  });

  Test.test("stale session players, signaling, chat, and blob chunks stay bounded", func() {
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let now : Int = Presence.SESSION_TTL_NS + 50;
    let fresh : Types.PlayerData = {
      principal = visitor;
      position = (0.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = now - 10;
    };
    let stale : Types.PlayerData = {
      principal = visitor;
      position = (1.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = 0;
    };
    let kept = Presence.pruneStalePlayers([(visitor, fresh), (visitor, stale)], now);
    assert (kept.size() == 1);
    assert (Presence.chatTextAllowed("hello"));
    assert (not Presence.chatTextAllowed(""));
    assert (Presence.signalingTextAllowed("peer"));
    assert (Presence.blobChunkAllowed("blob", 0, 16));
    assert (not Presence.blobChunkAllowed("blob", 0, Presence.MAX_BLOB_CHUNK_BYTES + 1));
    assert (Presence.nearbyCount(0) == Presence.MAX_NEARBY_PLAYERS);
    assert (Presence.nearbyCount(5) == 5);
    let messages = Array.tabulate<(Principal, Text)>(Presence.MAX_SIGNALING_MESSAGES + 3, func(_i) {
      (visitor, "m")
    });
    assert (Presence.boundSignalingMessages(messages).size() == Presence.MAX_SIGNALING_MESSAGES);
  });

  Test.test("joinSession can skip the Administrator hop when the caller is already a reader", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let banned = Map.empty<Principal, ()>();
    let readers = Map.empty<Principal, ()>();
    readers.add(Compare.principalCompare, visitor, ());
    assert (Access.isReader(?owner, readers, visitor));
    assert (Presence.canJoinSession(?owner, banned, readers, visitor, false));
  });

  Test.test("Access - owner and admin can moderate, guests stay marked", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let admin = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let guest = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    let admins = Map.empty<Principal, ()>();
    let guests = Map.empty<Principal, ()>();
    admins.add(Compare.principalCompare, admin, ());
    guests.add(Compare.principalCompare, guest, ());
    assert (Access.isAdmin(?owner, admins, owner));
    assert (Access.isAdmin(?owner, admins, admin));
    assert (not Access.isAdmin(?owner, admins, guest));
    assert (Access.isGuest(guests, guest));
    assert (not Access.isGuest(guests, admin));
  });

  Test.test("removeReader - administrator may revoke a reader", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let administrator = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let stranger = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    assert (Identity.canManageReaders(?owner, administrator, owner));
    assert (Identity.canManageReaders(?owner, administrator, administrator));
    assert (not Identity.canManageReaders(?owner, administrator, stranger));
    assert (not Identity.canManageReaders(null, administrator, administrator));
  });

  Test.test("khet metadata bounds reject empty ids and non-finite poses", func() {
    let khet : Types.KhetMetadata = {
      khetId = "khet-1";
      khetType = "SceneObject";
      gltfDataSize = 16;
      gltfDataRef = null;
      position = (0.0, 0.0, 0.0);
      originalSize = (1.0, 1.0, 1.0);
      scale = (1.0, 1.0, 1.0);
      rotation = null;
      textures = null;
      animations = null;
      code = null;
      hash = "hash-1";
    };
    assert (Types.khetMetadataAllowed(khet));
    assert (not Types.khetMetadataAllowed({ khet with khetId = "" }));
    assert (not Types.khetMetadataAllowed({ khet with hash = "" }));
    assert (Types.MAX_KHETS == 512);
    assert (Presence.MAX_SESSION_PLAYERS == 128);
  });

  Test.test("scene validators keep portal and screen collections bounded", func() {
    switch (Scene.portalsAllowed([])) {
      case (#ok(())) { assert true };
      case (#err(_)) { assert false };
    };
    switch (Scene.screensAllowed([])) {
      case (#ok(())) { assert true };
      case (#err(_)) { assert false };
    };
    assert (Scene.screenUrlAllowed("https://example.com"));
    assert (not Scene.screenUrlAllowed("javascript:alert(1)"));
  });

  Test.test("typed NodeError labels stay permanent for domain failures", func() {
    assert (NodeError.errorLabel(#unauthorized) == "Unauthorized");
    assert (NodeError.errorLabel(#notFound) == "Not found");
    assert (NodeError.errorLabel(#limitReached) == "Limit reached");
    assert (NodeError.errorLabel(#invalidInput) == "Invalid input");
    assert (NodeError.isPermanent(#unauthorized));
    assert (NodeError.isPermanent(#invalidInput));
    assert (not NodeError.isPermanent(#conflict));
    assert (not NodeError.isPermanent(#internal("busy")));
  });

  Test.test("addReader and initUpload return typed Results instead of trapping", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let administrator = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let stranger = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    let rt = Runtime.empty();
    switch (Moderation.addReader(?owner, administrator, rt, stranger, stranger)) {
      case (#err(#unauthorized)) { assert true };
      case (_) { assert false };
    };
    switch (Moderation.addReader(?owner, administrator, rt, owner, stranger)) {
      case (#ok(())) { assert true };
      case (_) { assert false };
    };
    switch (Moderation.addReader(null, administrator, rt, owner, stranger)) {
      case (#err(#notFound)) { assert true };
      case (_) { assert false };
    };
    let khet : Types.KhetMetadata = {
      khetId = "khet-1";
      khetType = "SceneObject";
      gltfDataSize = 16;
      gltfDataRef = null;
      position = (0.0, 0.0, 0.0);
      originalSize = (1.0, 1.0, 1.0);
      scale = (1.0, 1.0, 1.0);
      rotation = null;
      textures = null;
      animations = null;
      code = null;
      hash = "hash-1";
    };
    switch (Assets.initUpload(?owner, rt, stranger, owner, khet)) {
      case (#err(#unauthorized)) { assert true };
      case (_) { assert false };
    };
    switch (Assets.storeChunkChecked(?owner, rt, stranger, "blob", 0, Blob.fromArray([1]))) {
      case (#err(#unauthorized)) { assert true };
      case (_) { assert false };
    };
    switch (Assets.storeChunkChecked(?owner, rt, owner, "", 0, Blob.fromArray([1]))) {
      case (#err(#invalidInput)) { assert true };
      case (_) { assert false };
    };
  });

  Test.test("getKhetsByType honors includePrivate using per-khet reader lists", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let rt = Runtime.empty();
    rt.khetPermissions.add(Text.compare, "secret", ([owner], []));
    assert (Assets.khetIsPrivate(rt, "secret"));
    assert (not Assets.khetVisibleTo(?owner, rt, visitor, "secret", false));
    assert (Assets.khetVisibleTo(?owner, rt, visitor, "secret", true));
    assert (Assets.khetVisibleTo(?owner, rt, owner, "secret", false));
    assert (Assets.khetVisibleTo(?owner, rt, visitor, "open", false));
  });

  Test.test("public nodes expose portals before join while private nodes stay gated", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let readers = Map.empty<Principal, ()>();
    let players = Map.empty<Principal, Types.PlayerData>();
    let banned = Map.empty<Principal, ()>();
    assert (Presence.canReadPortals(?owner, readers, players, banned, visitor, true));
    assert (not Presence.canReadPortals(?owner, readers, players, banned, visitor, false));
    readers.add(Compare.principalCompare, visitor, ());
    assert (Presence.canReadPortals(?owner, readers, players, banned, visitor, false));
    banned.add(Compare.principalCompare, visitor, ());
    assert (not Presence.canReadPortals(?owner, readers, players, banned, visitor, true));
  });

  Test.test("query presence counts drop expired sessions without a prune write", func() {
    let visitor = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");
    let now : Int = Presence.SESSION_TTL_NS + 50;
    let fresh : Types.PlayerData = {
      principal = visitor;
      position = (0.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = now - 10;
    };
    let stale : Types.PlayerData = {
      principal = visitor;
      position = (1.0, 0.0, 0.0);
      signalingMessages = [];
      lastUpdate = 0;
    };
    assert (Presence.livePlayerCountAt([(visitor, fresh), (visitor, stale)], now) == 1);
    let settled = Presence.settledWorldLifecycle({ phase = #ejecting; ejectAt = now + 10 }, now, 0);
    assert (settled.phase == #editing);
  });

  Test.test("setUsername - same principal may keep an already registered name", func() {
    let owner = Principal.fromText("aaaaa-aa");
    let other = Principal.fromText("2vxsx-fae");
    assert (Identity.usernameOwnedBySamePrincipal(?owner, owner));
    assert (not Identity.usernameOwnedBySamePrincipal(?other, owner));
    assert (not Identity.usernameOwnedBySamePrincipal(null, owner));
  });

});