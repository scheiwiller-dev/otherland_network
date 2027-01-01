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

    /// Update: one-shot owner init. Callable only by a canister; traps if already initialized.
    public shared ({ caller }) func init(ownerPrincipal : Principal) : async () {
        assert (Option.isNull(owner));
        assert (caller.isCanister());
        administratorId := caller;
        owner := ?ownerPrincipal;
        rt.allowedReaders.add(Compare.principalCompare, ownerPrincipal, ());
        rt.allowedWriters.add(Compare.principalCompare, ownerPrincipal, ());
    };

    /// Update: retarget the administrator principal. Owner or current administrator.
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

    /// Update: accept cycles attached to this call.
    public shared func acceptCycles() : async () {
        ignore Cycles.accept<system>(Cycles.available());
    };

    /// Update: owner grants read access. Silent no-op when unauthorized.
    public shared({ caller }) func grantReadAccess(user: Principal) : async () {
        Moderation.grantRead(owner, rt, caller, user);
    };

    /// Update: owner revokes read access. Silent no-op when unauthorized.
    public shared({ caller }) func revokeReadAccess(user: Principal) : async () {
        Moderation.revokeRead(owner, rt, caller, user);
    };

    /// Update: owner or administrator grants write access. Silent no-op when unauthorized.
    public shared({ caller }) func grantWriteAccess(user: Principal) : async () {
        Moderation.grantWrite(owner, administratorId, rt, caller, user);
    };

    /// Update: owner or administrator revokes write access. Silent no-op when unauthorized.
    public shared({ caller }) func revokeWriteAccess(user: Principal) : async () {
        Moderation.revokeWrite(owner, administratorId, rt, caller, user);
    };

    /// Update: owner or administrator sets the moderator mirror. Silent no-op when unauthorized.
    public shared({ caller }) func setModerator(user : Principal, enabled : Bool) : async () {
        Moderation.setModerator(owner, administratorId, rt, caller, user, enabled);
    };

    /// Update: owner or administrator sets the guest mirror. Silent no-op when unauthorized.
    public shared({ caller }) func setGuest(user : Principal, enabled : Bool) : async () {
        Moderation.setGuest(owner, administratorId, rt, caller, user, enabled);
    };

    /// Update: start a khet upload, or reuse an existing blob when the hash matches.
    public shared ({ caller }) func initKhetUpload(khetMetadata : KhetMetadata) : async Result.Result<Types.KhetUpload, Types.NodeError> {
        Assets.initUpload(owner, rt, caller, Principal.fromActor(UserNode), khetMetadata)
    };

    /// Update: commit a pending khet after chunks land. Returns opt error text.
    public shared ({ caller }) func finalizeKhetUpload(khetId : Text, blobId : Text, totalChunks : Nat) : async ?Text {
        switch (owner) {
            case (?_own) {
                Assets.finalizeUpload(owner, rt, caller, khetId, blobId, totalChunks)
            };
            case null { ?"Owner not set" };
        }
    };

    /// Update: drop a pending khet upload.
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

    /// Query (0 cycles): one khet metadata record when the caller can read the world.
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

    /// Query (0 cycles): all readable khet metadata.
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

    /// Query (0 cycles): readable scene-object khets.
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

    /// Update: administrator or owner adds a reader.
    public shared({ caller }) func addReader(reader: Principal) : async Result.Result<(), Types.NodeError> {
        Moderation.addReader(owner, administratorId, rt, caller, reader)
    };

    /// Update: administrator or owner adds readers.
    public shared({ caller }) func addReaders(readers: [Principal]) : async Result.Result<(), Types.NodeError> {
        Moderation.addReaders(owner, administratorId, rt, caller, readers)
    };

    /// Update: administrator or owner removes a reader.
    public shared ({ caller }) func removeReader(reader : Principal) : async Result.Result<(), Types.NodeError> {
        Moderation.removeReader(owner, administratorId, rt, caller, reader)
    };

    /// Update: builder deletes a khet and drops an unreferenced blob.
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

    /// Update: owner wipes khets, worldState, and related scene metadata.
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

    /// Update: store one blob chunk (idempotent write).
    public shared ({ caller }) func storeBlobChunk(blobId : Text, chunkIndex : Nat, chunkData : Blob) : async Result.Result<(), Types.NodeError> {
        Assets.storeChunkChecked(owner, rt, caller, blobId, chunkIndex, chunkData)
    };

    /// Update: commit a standalone blob. Returns opt error text.
    public shared ({ caller }) func finalizeBlob(blobId : Text, totalSize : Nat, totalChunks : Nat) : async ?Text {
        if (not Access.isWriter(owner, rt.allowedWriters, caller)) {
            return ?"Unauthorized";
        };
        Assets.commitBlob(rt, blobId, totalSize, totalChunks)
    };

    /// Query (0 cycles): one blob chunk when the caller can read the world.
    public query ({ caller }) func getBlobChunk(blobId : Text, chunkIndex : Nat) : async ?Blob {
        if (not canReadWorld(caller)) { return null };
        Assets.getChunk(rt, blobId, chunkIndex)
    };

    /// Query (0 cycles): blob byte size when the caller can read the world.
    public query ({ caller }) func getBlobSize(blobId : Text) : async ?Nat {
        if (not canReadWorld(caller)) { return null };
        rt.blobMetaStore.get(Text.compare, blobId)
    };

    /// Update: delete a blob the caller may remove.
    public shared ({ caller }) func deleteBlob(blobId : Text) : async Result.Result<(), Types.NodeError> {
        if (not Access.isWriter(owner, rt.allowedWriters, caller)) { return #err(#unauthorized) };
        rt.blobStore.remove(Text.compare, blobId);
        rt.blobMetaStore.remove(Text.compare, blobId);
        #ok(())
    };

    /// Update: owner clears blob storage.
    public shared ({ caller }) func clearBlobs() : async Result.Result<(), Types.NodeError> {
        if (not Access.isOwner(owner, caller)) { return #err(#unauthorized) };
        rt.blobStore := Map.empty<Text, [(Nat, Blob)]>();
        rt.blobMetaStore := Map.empty<Text, Nat>();
        #ok(())
    };

    /// Update: join the live session. Returns the caller principal or a typed NodeError.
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

    /// Update: leave the live session and settle world lifecycle.
    public shared ({ caller }) func leaveSession() : async () {
        rt.players.remove(Compare.principalCompare, caller);
        Session.pruneStaleSessions(rt);
        worldLifecycle := Session.settleWorldLifecycle(rt, worldLifecycle);
    };

    /// Query (0 cycles): live session players. Moderator or in-session caller; otherwise empty.
    public query ({ caller }) func getSessionPlayers() : async [Types.SessionPlayer] {
        if (not canModerate(caller) and rt.players.get(Compare.principalCompare, caller) == null) {
            return [];
        };
        Session.sessionPlayers(rt)
    };

    /// Query (0 cycles): banned principals. Moderator only; otherwise empty.
    public query ({ caller }) func getBannedUsers() : async [Principal] {
        if (not canModerate(caller)) { return [] };
        rt.bannedUsers.keys().toArray()
    };

    /// Query (0 cycles): muted principals. Moderator or in-session caller; otherwise empty.
    public query ({ caller }) func getMutedUsers() : async [Principal] {
        if (not canModerate(caller) and rt.players.get(Compare.principalCompare, caller) == null) {
            return [];
        };
        rt.mutedUsers.keys().toArray()
    };

    /// Update: moderator kicks a user from the session.
    public shared ({ caller }) func kickUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.kickUser(owner, rt, caller, user)
    };

    /// Update: moderator bans a user.
    public shared ({ caller }) func banUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.banUser(owner, rt, caller, user)
    };

    /// Update: moderator lifts a ban.
    public shared ({ caller }) func unbanUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.unbanUser(owner, rt, caller, user)
    };

    /// Update: moderator mutes a user.
    public shared ({ caller }) func muteUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.muteUser(owner, rt, caller, user)
    };

    /// Update: moderator lifts a mute.
    public shared ({ caller }) func unmuteUser(user : Principal) : async Result.Result<(), Text> {
        Moderation.unmuteUser(owner, rt, caller, user)
    };

    /// Update: store the caller's session position keepalive.
    public shared ({ caller }) func updatePosition(pos: Position) : async () {
        Session.updatePosition(rt, caller, pos);
    };

    /// Query (0 cycles): live player positions when the caller can read them.
    public query ({ caller }) func getAllPlayerPositions() : async [(Principal, Position)] {
        Session.playerPositions(owner, rt, caller)
    };

    /// Update: enqueue a signaling payload for another in-session principal.
    public shared ({ caller }) func sendSignalingMessage(to: Principal, message: Text) : async () {
        Session.sendSignaling(rt, caller, to, message);
    };

    /// Query (0 cycles): the caller's signaling inbox. Does not clear the inbox.
    public query ({ caller }) func getSignalingMessages() : async [(Principal, Text)] {
        switch (rt.players.get(Compare.principalCompare, caller)) {
            case (?player) { player.signalingMessages };
            case null { [] };
        };
    };

    /// Update: builder updates khet transform metadata without replacing the blob.
    public shared ({ caller }) func updateKhetMetadata(khetId: Text, newMetadata: KhetMetadata) : async Result.Result<(), Text> {
        Assets.updateMetadata(owner, rt, caller, khetId, newMetadata)
    };

    /// Update: builder sets per-khet reader and writer lists.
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

    /// Query (0 cycles): readable khets of one type; private rows need includePrivate.
    public query({ caller }) func getKhetsByType(khetType: Text, includePrivate: Bool) : async [KhetMetadata] {
        if (not canReadWorld(caller)) { return [] };
        rt.khets.entries().map(func((_, v)) { v }).toArray().filter(
            func(k : KhetMetadata) : Bool {
                k.khetType == khetType and Assets.khetVisibleTo(owner, rt, caller, k.khetId, includePrivate)
            }
        )
    };

    /// Update: builder deletes a khet. Silent no-op when unauthorized.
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

    /// Query (0 cycles): owner-only khet metadata backup.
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

    /// Query (0 cycles): this node's cycle balance. Any caller.
    public query func getCyclesBalance() : async Nat {
        Cycles.balance()
    };

    /// Query (0 cycles): sum of stored blob bytes.
    public query func getStorageUsage() : async Nat {
        Assets.storageUsage(rt)
    };

    /// Update: owner sets the node username and registers it with administrator.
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

    /// Query (0 cycles): owner-only node username.
    public query ({ caller }) func getUsername() : async ?Text {
        switch (owner) {
            case (?own) {
                if (caller == own) username else null
            };
            case null { null };
        }
    };

    /// Query (0 cycles): closest live principals, capped at 20. No distance cutoff.
    public query ({ caller }) func getNearbyPlayers(count: Nat) : async [Principal] {
        Session.nearbyPlayers(rt, caller, count)
    };

    /// Update: append a chat message when the caller may speak.
    public shared ({ caller }) func sendChatMessage(message: Message) : async Result.Result<(), Types.NodeError> {
        if (not Session.canSendChat(owner, rt, caller)) { return #err(#unauthorized) };
        if (not Presence.chatTextAllowed(message.text)) { return #err(#invalidInput) };
        messages := Session.appendChat(messages, caller, message.text);
        #ok(())
    };

    /// Query (0 cycles): chat history when the caller can read the world.
    public query ({ caller }) func getChatHistory() : async [Message] {
        if (not canReadWorld(caller)) { return [] };
        messages
    };

    /// Query (0 cycles): screen metadata when the caller can read the world.
    public query ({ caller }) func getAllScreens() : async [ScreenMetadata] {
        if (not canReadWorld(caller)) { return [] };
        screenStore
    };

    /// Update: builder replaces screen metadata.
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

    /// Query (0 cycles): atmosphere config when the caller can read the world.
    public query ({ caller }) func getAtmosphere() : async ?AtmosphereConfig {
        if (not canReadWorld(caller)) { return null };
        atmosphereStore
    };

    /// Update: builder replaces atmosphere config.
    public shared ({ caller }) func setAtmosphere(config : AtmosphereConfig) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (not Scene.atmosphereAllowed(config)) { return #err("Invalid atmosphere") };
        atmosphereStore := ?config;
        #ok(())
    };

    /// Query (0 cycles): world lights when the caller can read the world.
    public query ({ caller }) func getWorldLights() : async [WorldLight] {
        if (not canReadWorld(caller)) { return [] };
        lightStore
    };

    /// Update: builder replaces world lights.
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

    /// Query (0 cycles): outliner folders when the caller can read the world.
    public query ({ caller }) func getOutlinerFolders() : async [OutlinerFolder] {
        if (not canReadWorld(caller)) { return [] };
        outlinerFolderStore
    };

    /// Update: builder replaces outliner folders.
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

    /// Query (0 cycles): khet labels and folders when the caller can read the world.
    public query ({ caller }) func getKhetSceneMeta() : async [KhetSceneMeta] {
        if (not canReadWorld(caller)) { return [] };
        khetSceneMetaStore
    };

    /// Update: builder replaces khet scene metadata.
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

    /// Query (0 cycles): object behaviors when the caller can read the world.
    public query ({ caller }) func getObjectBehaviors() : async [ObjectBehavior] {
        if (not canReadWorld(caller)) { return [] };
        behaviorStore
    };

    /// Update: builder replaces object behaviors.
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

    /// Query (0 cycles): interaction points when the caller can read the world.
    public query ({ caller }) func getInteractionPoints() : async [InteractionPoint] {
        if (not canReadWorld(caller)) { return [] };
        interactionStore
    };

    /// Update: builder replaces interaction points.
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

    /// Query (0 cycles): persistent worldState entries when the caller can read the world.
    public query ({ caller }) func getWorldState() : async [WorldStateEntry] {
        if (not canReadWorld(caller)) { return [] };
        worldStateStore
    };

    /// Update: merge a rate-limited persistent worldState batch.
    public shared ({ caller }) func setWorldStateBatch(entries : [WorldStateEntry]) : async Result.Result<(), Text> {
        switch (World.applyBatch(owner, rt, caller, worldStateStore, entries)) {
          case (#err(message)) { #err(message) };
          case (#ok(next)) {
            worldStateStore := next;
            #ok(())
          };
        }
    };

    /// Update: writer or admin clears all persistent worldState.
    public shared ({ caller }) func resetWorldState() : async Result.Result<(), Text> {
        if (not WorldState.canResetWorldState(owner, rt.allowedWriters, rt.moderators, caller)) {
            return #err("Unauthorized");
        };
        worldStateStore := [];
        #ok(())
    };

    /// Update: writer or admin deletes one khet's worldState entry.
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

    /// Query (0 cycles): avatar policy when the caller can read the world.
    public query ({ caller }) func getAvatarPolicy() : async AvatarPolicy {
        if (not canReadWorld(caller)) { return Types.defaultAvatarPolicy() };
        switch (avatarPolicyStore) {
            case (?policy) { policy };
            case null { Types.defaultAvatarPolicy() };
        }
    };

    /// Update: builder replaces avatar policy.
    public shared ({ caller }) func setAvatarPolicy(policy : AvatarPolicy) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (not Types.avatarPolicyAllowed(policy)) { return #err("Invalid avatar policy") };
        avatarPolicyStore := ?policy;
        #ok(())
    };

    /// Query (0 cycles): standard avatar list when the caller can read the world.
    public query ({ caller }) func getStandardAvatars() : async [StandardAvatar] {
        if (not canReadWorld(caller)) { return [] };
        standardAvatarStore
    };

    /// Update: builder replaces the standard avatar list.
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

    /// Query (0 cycles): portals. Public nodes allow pre-join reads; private nodes require authorized readers.
    public query ({ caller }) func getPortals() : async [PortalMetadata] {
        if (not Presence.canReadPortals(owner, rt.allowedReaders, rt.players, rt.bannedUsers, caller, nodeIsPublic)) {
            return [];
        };
        portalStore
    };

    /// Update: owner or administrator sets the public flag used by getPortals.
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

    /// Query (0 cycles): whether this node is public.
    public query func getNodePublic() : async Bool {
        nodeIsPublic
    };

    /// Update: builder replaces portal metadata (capped).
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

    /// Query (0 cycles): settled world lifecycle phase.
    public query func getWorldLifecycle() : async WorldLifecycle {
        Presence.settledWorldLifecycle(worldLifecycle, Time.now(), Session.queryLivePlayerCount(rt))
    };

    /// Query (0 cycles): live player count. Moderator or builder only; otherwise 0.
    public query ({ caller }) func getLivePlayerCount() : async Nat {
        if (not canModerate(caller) and not canBuild(caller)) { return 0 };
        Session.queryLivePlayerCount(rt)
    };

    /// Update: builder starts a live-to-editing eject with a grace period.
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

    /// Update: builder marks the world as editing.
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

    /// Update: builder marks the world as live.
    public shared ({ caller }) func flagWorldLive() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        worldLifecycle := Types.defaultWorldLifecycle();
        #ok(worldLifecycle)
    };

    /// Update: builder finishes an eject and settles lifecycle.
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
