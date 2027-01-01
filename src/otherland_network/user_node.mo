// UserNode actor entrypoint: one world canister with khets, chunked assets,
// scene metadata, live sessions, and optional persistent worldState.
// Stable arrays stay on this actor so upgrades keep the existing heap layout.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Blob "mo:core/Blob";
import Result "mo:core/Result";
import Time "mo:core/Time";
import Cycles "mo:core/Cycles";
import Int "mo:core/Int";
import Iter "mo:core/Iter";
import Array "mo:core/Array";

import Types "common/types";
import Compare "common/compare";
import Access "common/access";
import Presence "common/presence";
import Identity "common/identity";
import WorldState "common/worldState";
import Runtime "user_node/runtime";
import Assets "user_node/assets";
import Moderation "user_node/moderation";
import Scene "user_node/scene";
import Session "user_node/session";
import World "user_node/world";

actor UserNode {

    var administratorId : Principal = Principal.fromText("aaaaa-aa");

    type Position     = Types.Position;
    type KhetMetadata = Types.KhetMetadata;
    type ScreenMetadata = Types.ScreenMetadata;
    type Message      = Types.Message;
    type WorldLifecycle = Types.WorldLifecycle;
    type AtmosphereConfig = Types.AtmosphereConfig;
    type WorldLight = Types.WorldLight;
    type OutlinerFolder = Types.OutlinerFolder;
    type KhetSceneMeta = Types.KhetSceneMeta;
    type ObjectBehavior = Types.ObjectBehavior;
    type InteractionPoint = Types.InteractionPoint;
    type WorldStateEntry = Types.WorldStateEntry;
    type PortalMetadata = Types.PortalMetadata;
    type AvatarPolicy = Types.AvatarPolicy;
    type StandardAvatar = Types.StandardAvatar;

    // Stable variables. Names and types must stay identical across upgrades.
    var owner : ?Principal = null;
    var allowedReadersEntries : [(Principal, ())] = [];
    var allowedWritersEntries : [(Principal, ())] = [];
    var khetStore : [(Text, KhetMetadata)] = [];
    var khetPermissionsEntries : [(Text, ([Principal], [Principal]))] = [];
    var pendingKhetStore : [(Text, KhetMetadata)] = [];
    var hashToBlobIdStore : [(Text, (Text, Bool))] = [];
    var blobStoreStable : [(Text, [(Nat, Blob)])] = [];
    var blobMetaStoreStable : [(Text, Nat)] = [];
    var messages : [Message] = [];
    var playerStore : [(Principal, Types.PlayerData)] = [];
    var username: ?Text = null;
    var bannedUsersEntries : [(Principal, ())] = [];
    var mutedUsersEntries : [(Principal, ())] = [];
    var moderatorEntries : [(Principal, ())] = [];
    var screenStore : [ScreenMetadata] = [];
    var guestEntries : [(Principal, ())] = [];
    var worldLifecycle : WorldLifecycle = Types.defaultWorldLifecycle();
    var atmosphereStore : ?AtmosphereConfig = null;
    var lightStore : [WorldLight] = [];
    var behaviorStore : [ObjectBehavior] = [];
    var interactionStore : [InteractionPoint] = [];
    var portalStore : [PortalMetadata] = [];
    var avatarPolicyStore : ?AvatarPolicy = null;
    var standardAvatarStore : [StandardAvatar] = [];
    var outlinerFolderStore : [OutlinerFolder] = [];
    var khetSceneMetaStore : [KhetSceneMeta] = [];
    var worldStateStore : [WorldStateEntry] = [];
    // Public nodes expose getPortals before join. Default false matches allowlist provisioning.
    var nodeIsPublic : Bool = false;

    transient var rt = Runtime.restore(
        allowedReadersEntries,
        allowedWritersEntries,
        khetStore,
        pendingKhetStore,
        hashToBlobIdStore,
        blobStoreStable,
        blobMetaStoreStable,
        khetPermissionsEntries,
        playerStore,
        bannedUsersEntries,
        mutedUsersEntries,
        moderatorEntries,
        guestEntries,
    );

    system func preupgrade() {
        let snap = Runtime.snapshot(rt);
        allowedReadersEntries := snap.allowedReadersEntries;
        allowedWritersEntries := snap.allowedWritersEntries;
        khetStore := snap.khetStore;
        pendingKhetStore := snap.pendingKhetStore;
        hashToBlobIdStore := snap.hashToBlobIdStore;
        blobStoreStable := snap.blobStoreStable;
        blobMetaStoreStable := snap.blobMetaStoreStable;
        khetPermissionsEntries := snap.khetPermissionsEntries;
        playerStore := snap.playerStore;
        bannedUsersEntries := snap.bannedUsersEntries;
        mutedUsersEntries := snap.mutedUsersEntries;
        moderatorEntries := snap.moderatorEntries;
        guestEntries := snap.guestEntries;
    };

    system func postupgrade() {
        rt := Runtime.restore(
            allowedReadersEntries,
            allowedWritersEntries,
            khetStore,
            pendingKhetStore,
            hashToBlobIdStore,
            blobStoreStable,
            blobMetaStoreStable,
            khetPermissionsEntries,
            playerStore,
            bannedUsersEntries,
            mutedUsersEntries,
            moderatorEntries,
            guestEntries,
        );
        worldLifecycle := Session.settleWorldLifecycle(rt, worldLifecycle);
    };

    func canReadWorld(caller : Principal) : Bool {
        Assets.canReadWorld(owner, rt, caller)
    };

    func canModerate(caller : Principal) : Bool {
        Moderation.canModerate(owner, rt, caller)
    };

    func canBuild(caller : Principal) : Bool {
        Assets.canBuild(owner, rt, caller)
    };

    func dropWorldStateKhet(khetId : Text) {
        worldStateStore := WorldState.removeKhet(worldStateStore, khetId);
    };

    func dropKhetSideState(khetId : Text) {
        khetSceneMetaStore := khetSceneMetaStore.filter(func(meta) { meta.khetId != khetId });
        dropWorldStateKhet(khetId);
    };

    func administratorAllows(caller : Principal) : async Bool {
        switch (owner) {
            case null { false };
            case (?own) {
                if (administratorId == Principal.fromText("aaaaa-aa")) { return false };
                let administrator = actor(administratorId.toText()) : actor {
                    canPrincipalAccessNode : (Principal, Principal) -> async Bool;
                };
                try {
                    await administrator.canPrincipalAccessNode(caller, own)
                } catch (_) {
                    false
                }
            };
        }
    };

    public shared ({ caller }) func init(ownerPrincipal : Principal) : async () {
        assert (Option.isNull(owner));
        assert (caller.isCanister());
        administratorId := caller;
        owner := ?ownerPrincipal;
        rt.allowedReaders.add(Compare.principalCompare, ownerPrincipal, ());
        rt.allowedWriters.add(Compare.principalCompare, ownerPrincipal, ());
    };

    public shared ({ caller }) func setAdministratorId(newAdministrator : Principal) : async Result.Result<(), Text> {
        switch (owner) {
            case (?own) {
                if (caller != own and caller != administratorId) {
                    return #err("Unauthorized");
                };
            };
            case null {
                if (caller != administratorId) {
                    return #err("Unauthorized");
                };
            };
        };
        administratorId := newAdministrator;
        #ok(())
    };

    public shared func acceptCycles() : async () {
        ignore Cycles.accept<system>(Cycles.available());
    };

    public shared({ caller }) func grantReadAccess(user: Principal) : async () {
        Moderation.grantRead(owner, rt, caller, user);
    };

    public shared({ caller }) func revokeReadAccess(user: Principal) : async () {
        Moderation.revokeRead(owner, rt, caller, user);
    };

    public shared({ caller }) func grantWriteAccess(user: Principal) : async () {
        Moderation.grantWrite(owner, administratorId, rt, caller, user);
    };

    public shared({ caller }) func revokeWriteAccess(user: Principal) : async () {
        Moderation.revokeWrite(owner, administratorId, rt, caller, user);
    };

    public shared({ caller }) func setModerator(user : Principal, enabled : Bool) : async () {
        Moderation.setModerator(owner, administratorId, rt, caller, user, enabled);
    };

    public shared({ caller }) func setGuest(user : Principal, enabled : Bool) : async () {
        Moderation.setGuest(owner, administratorId, rt, caller, user, enabled);
    };

    public shared ({ caller }) func initKhetUpload(khetMetadata : KhetMetadata) : async Result.Result<Types.KhetUpload, Types.NodeError> {
        Assets.initUpload(owner, rt, caller, Principal.fromActor(UserNode), khetMetadata)
    };

    public shared ({ caller }) func finalizeKhetUpload(khetId : Text, blobId : Text, totalChunks : Nat) : async ?Text {
        switch (owner) {
            case (?_own) {
                Assets.finalizeUpload(owner, rt, caller, khetId, blobId, totalChunks)
            };
            case null { ?"Owner not set" };
        }
    };

    public shared ({ caller }) func abortKhetUpload(khetId : Text) : async Result.Result<(), Types.NodeError> {
        switch (owner) {
            case (?_own) {
                if (not canBuild(caller)) { return #err(#unauthorized) };
                rt.pendingKhets.remove(Text.compare, khetId);
                #ok(())
            };
            case null { #err(#notFound) };
        }
    };

    public query ({ caller }) func getKhet(khetId : Text) : async ?KhetMetadata {
        switch (owner) {
            case (?_own) {
                if (canReadWorld(caller)) {
                    return rt.khets.get(Text.compare, khetId);
                };
                null
            };
            case null { null };
        }
    };

    public query ({ caller }) func getAllKhets() : async [KhetMetadata] {
        switch (owner) {
            case (?_own) {
                if (canReadWorld(caller)) {
                    return rt.khets.entries().map(func((_, v)) { v }).toArray();
                };
                []
            };
            case null { [] };
        }
    };

    public query ({ caller }) func getSceneObjectKhets() : async [KhetMetadata] {
        switch (owner) {
            case (?_own) {
                if (canReadWorld(caller)) {
                    let allKhets = rt.khets.entries().toArray();
                    let filtered = allKhets.filter<(Text, KhetMetadata)>(
                        func((_, khet)) { khet.khetType == "SceneObject" },
                    );
                    return filtered.map<(Text, KhetMetadata), KhetMetadata>(func((_, khet)) { khet });
                };
                []
            };
            case null { [] };
        }
    };

    public shared({ caller }) func addReader(reader: Principal) : async Result.Result<(), Types.NodeError> {
        Moderation.addReader(owner, administratorId, rt, caller, reader)
    };

    public shared({ caller }) func addReaders(readers: [Principal]) : async Result.Result<(), Types.NodeError> {
        Moderation.addReaders(owner, administratorId, rt, caller, readers)
    };

    public shared ({ caller }) func removeReader(reader : Principal) : async Result.Result<(), Types.NodeError> {
        Moderation.removeReader(owner, administratorId, rt, caller, reader)
    };

    public shared ({ caller }) func removeKhet(khetId : Text) : async Result.Result<(), Types.NodeError> {
        switch (owner) {
            case (?_own) {
                if (not canBuild(caller)) { return #err(#unauthorized) };
                let blobId = switch (rt.khets.get(Text.compare, khetId)) {
                  case (?khet) {
                    switch (khet.gltfDataRef) { case (?ref) { ?ref.1 }; case null { null } }
                  };
                  case null { ?khetId };
                };
                rt.khets.remove(Text.compare, khetId);
                rt.pendingKhets.remove(Text.compare, khetId);
                dropKhetSideState(khetId);
                switch (blobId) {
                  case (?id) { Assets.dropUnreferencedBlob(rt, id) };
                  case null {};
                };
                #ok(())
            };
            case null { #err(#notFound) };
        }
    };

    public shared ({ caller }) func clearAllKhets() : async Result.Result<(), Types.NodeError> {
        switch (owner) {
            case (?own) {
                if (caller != own) { return #err(#unauthorized) };
                rt.khets := Map.empty<Text, KhetMetadata>();
                rt.pendingKhets := Map.empty<Text, KhetMetadata>();
                rt.hashToBlobId := Map.empty<Text, (Text, Bool)>();
                worldStateStore := [];
                khetSceneMetaStore := [];
                #ok(())
            };
            case null { #err(#notFound) };
        }
    };

    public shared ({ caller }) func storeBlobChunk(blobId : Text, chunkIndex : Nat, chunkData : Blob) : async Result.Result<(), Types.NodeError> {
        Assets.storeChunkChecked(owner, rt, caller, blobId, chunkIndex, chunkData)
    };

    public shared ({ caller }) func finalizeBlob(blobId : Text, totalSize : Nat, totalChunks : Nat) : async ?Text {
        if (not Access.isWriter(owner, rt.allowedWriters, caller)) {
            return ?"Unauthorized";
        };
        Assets.commitBlob(rt, blobId, totalSize, totalChunks)
    };

    public query ({ caller }) func getBlobChunk(blobId : Text, chunkIndex : Nat) : async ?Blob {
        if (not canReadWorld(caller)) { return null };
        Assets.getChunk(rt, blobId, chunkIndex)
    };

    public query ({ caller }) func getBlobSize(blobId : Text) : async ?Nat {
        if (not canReadWorld(caller)) { return null };
        rt.blobMetaStore.get(Text.compare, blobId)
    };

    public shared ({ caller }) func deleteBlob(blobId : Text) : async Result.Result<(), Types.NodeError> {
        if (not Access.isWriter(owner, rt.allowedWriters, caller)) { return #err(#unauthorized) };
        rt.blobStore.remove(Text.compare, blobId);
        rt.blobMetaStore.remove(Text.compare, blobId);
        #ok(())
    };

    public shared ({ caller }) func clearBlobs() : async Result.Result<(), Types.NodeError> {
        if (not Access.isOwner(owner, caller)) { return #err(#unauthorized) };
        rt.blobStore := Map.empty<Text, [(Nat, Blob)]>();
        rt.blobMetaStore := Map.empty<Text, Nat>();
        #ok(())
    };

    public shared ({ caller }) func joinSession() : async Result.Result<Principal, Types.NodeError> {
        if (Option.isNull(owner)) { return #err(#notFound) };
        Session.pruneStaleSessions(rt);
        let locallyAllowed = Access.isOwner(owner, caller) or Access.isReader(owner, rt.allowedReaders, caller);
        let allowedByAdministrator = if (locallyAllowed) { false } else { await administratorAllows(caller) };
        let (allowedLive, settled) = Session.liveJoinAllowed(rt, worldLifecycle);
        worldLifecycle := settled;
        if (not allowedLive) { return #err(#conflict) };
        if (not Presence.canJoinSession(owner, rt.bannedUsers, rt.allowedReaders, caller, allowedByAdministrator or locallyAllowed)) {
            return #err(#unauthorized);
        };
        if (rt.players.size() >= Presence.MAX_SESSION_PLAYERS and rt.players.get(Compare.principalCompare, caller) == null) {
            return #err(#limitReached);
        };
        rt.players.add(Compare.principalCompare, caller, {
            principal = caller;
            position = (0.0, 0.0, 0.0);
            signalingMessages = [];
            lastUpdate = Time.now();
        });
        #ok(caller)
    };

    public shared ({ caller }) func leaveSession() : async () {
        rt.players.remove(Compare.principalCompare, caller);
        Session.pruneStaleSessions(rt);
        worldLifecycle := Session.settleWorldLifecycle(rt, worldLifecycle);
    };

    public query ({ caller }) func getSessionPlayers() : async [Types.SessionPlayer] {
        if (not canModerate(caller) and rt.players.get(Compare.principalCompare, caller) == null) {
            return [];
        };
        Session.sessionPlayers(rt)
    };

    public query ({ caller }) func getBannedUsers() : async [Principal] {
        if (not canModerate(caller)) { return [] };
        rt.bannedUsers.keys().toArray()
    };

    public query ({ caller }) func getMutedUsers() : async [Principal] {
        if (not canModerate(caller) and rt.players.get(Compare.principalCompare, caller) == null) {
            return [];
        };
        rt.mutedUsers.keys().toArray()
    };

    public shared ({ caller }) func kickUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.kickUser(owner, rt, caller, user)
    };

    public shared ({ caller }) func banUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.banUser(owner, rt, caller, user)
    };

    public shared ({ caller }) func unbanUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.unbanUser(owner, rt, caller, user)
    };

    public shared ({ caller }) func muteUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.muteUser(owner, rt, caller, user)
    };

    public shared ({ caller }) func unmuteUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.unmuteUser(owner, rt, caller, user)
    };

    public shared ({ caller }) func updatePosition(pos: Position) : async () {
        Session.updatePosition(rt, caller, pos);
    };

    public query ({ caller }) func getAllPlayerPositions() : async [(Principal, Position)] {
        Session.playerPositions(owner, rt, caller)
    };

    public shared ({ caller }) func sendSignalingMessage(to: Principal, message: Text) : async () {
        Session.sendSignaling(rt, caller, to, message);
    };

    public query ({ caller }) func getSignalingMessages() : async [(Principal, Text)] {
        switch (rt.players.get(Compare.principalCompare, caller)) {
            case (?player) { player.signalingMessages };
            case null { [] };
        };
    };

    public shared ({ caller }) func updateKhetMetadata(khetId: Text, newMetadata: KhetMetadata) : async Result.Result<(), Text> {
        Assets.updateMetadata(owner, rt, caller, khetId, newMetadata)
    };

    public shared({ caller }) func updateKhetPermission(khetId: Text, allowedReadersList: [Principal], allowedWritersList: [Principal]) : async Result.Result<(), Text> {
        switch (owner) {
        case (?own) { if (caller != own) return #err("Only owner"); };
        case null { return #err("Owner not set"); };
        };
        if (allowedReadersList.size() > Types.MAX_KHET_ACL or allowedWritersList.size() > Types.MAX_KHET_ACL) {
            return #err("Too many khet permissions");
        };
        rt.khetPermissions.add(Text.compare, khetId, (allowedReadersList, allowedWritersList));
        #ok(())
    };

    public query({ caller }) func getKhetsByType(khetType: Text, includePrivate: Bool) : async [KhetMetadata] {
        if (not canReadWorld(caller)) { return [] };
        rt.khets.entries().map(func((_, v)) { v }).toArray().filter(
            func(k : KhetMetadata) : Bool {
                k.khetType == khetType and Assets.khetVisibleTo(owner, rt, caller, k.khetId, includePrivate)
            }
        )
    };

    public shared({ caller }) func deleteKhet(khetId: Text) : async () {
        switch (owner) {
            case (?_own) {
                if (canBuild(caller)) {
                    let blobId = switch (rt.khets.get(Text.compare, khetId)) {
                      case (?khet) {
                        switch (khet.gltfDataRef) { case (?ref) { ?ref.1 }; case null { null } }
                      };
                      case null { null };
                    };
                    rt.khets.remove(Text.compare, khetId);
                    rt.pendingKhets.remove(Text.compare, khetId);
                    dropKhetSideState(khetId);
                    switch (blobId) {
                      case (?id) { Assets.dropUnreferencedBlob(rt, id) };
                      case null {};
                    };
                };
            };
            case null {};
        };
    };

    public query({ caller }) func backupKhets() : async Types.KhetBackup {
        switch (owner) {
            case (?own) {
                if (caller == own) {
                    { khets = rt.khets.entries().map(func((_, v)) { v }).toArray() }
                } else {
                    { khets = [] }
                }
            };
            case null { { khets = [] } };
        }
    };

    public query func getCyclesBalance() : async Nat {
        Cycles.balance()
    };

    public query func getStorageUsage() : async Nat {
        Assets.storageUsage(rt)
    };

    public shared({ caller }) func setUsername(newName: Text) : async Result.Result<(), Text> {
        let own = switch (owner) {
            case (?o) { o };
            case null { return #err("Owner not set"); };
        };
        if (caller != own) return #err("Only owner can set username");

        let administrator = actor(administratorId.toText()) : actor {
            isUsernameTaken : (Text) -> async Bool;
            registerUsername : (Text, Principal) -> async Result.Result<(), Text>;
            resolveUsername : (Text) -> async ?Principal;
            getUsername : (Principal) -> async ?Text;
        };
        let sameName = switch (username) {
            case (?current) { current.toLower() == newName.toLower() };
            case null { false };
        };
        if (not sameName) {
            let taken = await administrator.isUsernameTaken(newName);
            if (taken) {
                let registeredOwner = await administrator.resolveUsername(newName);
                let ownedHere = switch (await administrator.getUsername(own)) {
                    case (?current) { current.toLower() == newName.toLower() };
                    case null { false };
                };
                if (not Identity.usernameOwnedBySamePrincipal(registeredOwner, own) and not ownedHere) {
                    return #err("Username already taken");
                };
            };
        };

        switch (await administrator.registerUsername(newName, own)) {
            case (#ok(())) {
                username := ?newName;
                #ok(())
            };
            case (#err(msg)) { #err("Failed to register username: " # msg) };
        };
    };

    public query ({ caller }) func getUsername() : async ?Text {
        switch (owner) {
            case (?own) {
                if (caller == own) username else null
            };
            case null { null };
        }
    };

    public query ({ caller }) func getNearbyPlayers(count: Nat) : async [Principal] {
        Session.nearbyPlayers(rt, caller, count)
    };

    public shared ({ caller }) func sendChatMessage(message: Message) : async Result.Result<(), Types.NodeError> {
        if (not Session.canSendChat(owner, rt, caller)) { return #err(#unauthorized) };
        if (not Presence.chatTextAllowed(message.text)) { return #err(#invalidInput) };
        messages := Session.appendChat(messages, caller, message.text);
        #ok(())
    };

    public query ({ caller }) func getChatHistory() : async [Message] {
        if (not canReadWorld(caller)) { return [] };
        messages
    };

    public query ({ caller }) func getAllScreens() : async [ScreenMetadata] {
        if (not canReadWorld(caller)) { return [] };
        screenStore
    };

    public shared ({ caller }) func setScreens(screens : [ScreenMetadata]) : async Result.Result<(), Text> {
        if (not Access.isWriter(owner, rt.allowedWriters, caller)) {
            return #err("Unauthorized");
        };
        switch (Scene.screensAllowed(screens)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            screenStore := screens;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getAtmosphere() : async ?AtmosphereConfig {
        if (not canReadWorld(caller)) { return null };
        atmosphereStore
    };

    public shared ({ caller }) func setAtmosphere(config : AtmosphereConfig) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (not Scene.atmosphereAllowed(config)) { return #err("Invalid atmosphere") };
        atmosphereStore := ?config;
        #ok(())
    };

    public query ({ caller }) func getWorldLights() : async [WorldLight] {
        if (not canReadWorld(caller)) { return [] };
        lightStore
    };

    public shared ({ caller }) func setWorldLights(lights : [WorldLight]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.lightsAllowed(lights)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            lightStore := lights;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getOutlinerFolders() : async [OutlinerFolder] {
        if (not canReadWorld(caller)) { return [] };
        outlinerFolderStore
    };

    public shared ({ caller }) func setOutlinerFolders(folders : [OutlinerFolder]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.foldersAllowed(folders)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            outlinerFolderStore := folders;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getKhetSceneMeta() : async [KhetSceneMeta] {
        if (not canReadWorld(caller)) { return [] };
        khetSceneMetaStore
    };

    public shared ({ caller }) func setKhetSceneMeta(entries : [KhetSceneMeta]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.sceneMetaAllowed(entries)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            khetSceneMetaStore := entries;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getObjectBehaviors() : async [ObjectBehavior] {
        if (not canReadWorld(caller)) { return [] };
        behaviorStore
    };

    public shared ({ caller }) func setObjectBehaviors(behaviors : [ObjectBehavior]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.behaviorsAllowed(behaviors)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            behaviorStore := behaviors;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getInteractionPoints() : async [InteractionPoint] {
        if (not canReadWorld(caller)) { return [] };
        interactionStore
    };

    public shared ({ caller }) func setInteractionPoints(points : [InteractionPoint]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.interactionsAllowed(points)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            interactionStore := points;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getWorldState() : async [WorldStateEntry] {
        if (not canReadWorld(caller)) { return [] };
        worldStateStore
    };

    public shared ({ caller }) func setWorldStateBatch(entries : [WorldStateEntry]) : async Result.Result<(), Text> {
        switch (World.applyBatch(owner, rt, caller, worldStateStore, entries)) {
          case (#err(message)) { #err(message) };
          case (#ok(next)) {
            worldStateStore := next;
            #ok(())
          };
        }
    };

    public shared ({ caller }) func resetWorldState() : async Result.Result<(), Text> {
        if (not WorldState.canResetWorldState(owner, rt.allowedWriters, rt.moderators, caller)) {
            return #err("Unauthorized");
        };
        worldStateStore := [];
        #ok(())
    };

    public shared ({ caller }) func deleteWorldState(khetId : Text) : async Result.Result<(), Text> {
        if (not WorldState.canResetWorldState(owner, rt.allowedWriters, rt.moderators, caller)) {
            return #err("Unauthorized");
        };
        if (khetId.size() == 0 or khetId.size() > WorldState.MAX_KHET_ID) {
            return #err("Invalid khet id");
        };
        dropWorldStateKhet(khetId);
        #ok(())
    };

    public query ({ caller }) func getAvatarPolicy() : async AvatarPolicy {
        if (not canReadWorld(caller)) { return Types.defaultAvatarPolicy() };
        switch (avatarPolicyStore) {
            case (?policy) { policy };
            case null { Types.defaultAvatarPolicy() };
        }
    };

    public shared ({ caller }) func setAvatarPolicy(policy : AvatarPolicy) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (not Types.avatarPolicyAllowed(policy)) { return #err("Invalid avatar policy") };
        avatarPolicyStore := ?policy;
        #ok(())
    };

    public query ({ caller }) func getStandardAvatars() : async [StandardAvatar] {
        if (not canReadWorld(caller)) { return [] };
        standardAvatarStore
    };

    public shared ({ caller }) func setStandardAvatars(avatars : [StandardAvatar]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.avatarsAllowed(avatars)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            standardAvatarStore := avatars;
            #ok(())
          };
        }
    };

    public query ({ caller }) func getPortals() : async [PortalMetadata] {
        if (not Presence.canReadPortals(owner, rt.allowedReaders, rt.players, rt.bannedUsers, caller, nodeIsPublic)) {
            return [];
        };
        portalStore
    };

    public shared ({ caller }) func setNodePublic(isPublic : Bool) : async Result.Result<(), Types.NodeError> {
        switch (owner) {
            case (?own) {
                if (caller != own and caller != administratorId) { return #err(#unauthorized) };
                nodeIsPublic := isPublic;
                #ok(())
            };
            case null { #err(#notFound) };
        }
    };

    public query func getNodePublic() : async Bool {
        nodeIsPublic
    };

    public shared ({ caller }) func setPortals(portals : [PortalMetadata]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        switch (Scene.portalsAllowed(portals)) {
          case (#err(message)) { #err(message) };
          case (#ok(())) {
            portalStore := portals;
            #ok(())
          };
        }
    };

    public query func getWorldLifecycle() : async WorldLifecycle {
        Presence.settledWorldLifecycle(worldLifecycle, Time.now(), Session.queryLivePlayerCount(rt))
    };

    public query ({ caller }) func getLivePlayerCount() : async Nat {
        if (not canModerate(caller) and not canBuild(caller)) { return 0 };
        Session.queryLivePlayerCount(rt)
    };

    public shared ({ caller }) func beginWorldEject(graceNs : Int) : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        if (not Presence.ejectGraceAllowed(graceNs)) { return #err("Grace period must be 1 second to 60 minutes") };
        worldLifecycle := Session.settleWorldLifecycle(rt, worldLifecycle);
        if (Session.livePlayerCount(rt) == 0) {
            worldLifecycle := { phase = #editing; ejectAt = 0 };
            return #ok(worldLifecycle);
        };
        worldLifecycle := { phase = #ejecting; ejectAt = Time.now() + graceNs };
        #ok(worldLifecycle)
    };

    public shared ({ caller }) func flagWorldEditing() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        worldLifecycle := Session.settleWorldLifecycle(rt, worldLifecycle);
        if (Session.livePlayerCount(rt) > 0) {
            return #err("Live visitors are still in this world");
        };
        worldLifecycle := { phase = #editing; ejectAt = 0 };
        rt.players := Map.empty<Principal, Types.PlayerData>();
        #ok(worldLifecycle)
    };

    public shared ({ caller }) func flagWorldLive() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        worldLifecycle := Types.defaultWorldLifecycle();
        #ok(worldLifecycle)
    };

    public shared ({ caller }) func completeWorldEject() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        worldLifecycle := Session.settleWorldLifecycle(rt, worldLifecycle);
        switch (worldLifecycle.phase) {
            case (#ejecting) {
                if (Time.now() < worldLifecycle.ejectAt and Session.livePlayerCount(rt) > 0) {
                    return #err("Grace period is still running");
                };
            };
            case (#editing) { return #ok(worldLifecycle) };
            case (#live) { return #err("World is live") };
        };
        rt.players := Map.empty<Principal, Types.PlayerData>();
        worldLifecycle := { phase = #editing; ejectAt = 0 };
        #ok(worldLifecycle)
    };
};
