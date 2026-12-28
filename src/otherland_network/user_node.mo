import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Nat "mo:core/Nat";
import Iter "mo:core/Iter";
import Text "mo:core/Text";
import Blob "mo:core/Blob";
import Array "mo:core/Array";
import Result "mo:core/Result";
import Time "mo:core/Time";
import Order "mo:core/Order";
import Float "mo:core/Float";
import Cycles "mo:core/Cycles";

import Types "types";
import Compare "compare";
import Access "access";
import Presence "presence";
import Identity "identity";
import WorldState "worldState";

actor UserNode {

    // Set on init() to the factory canister that created this node.
    var administratorId : Principal = Principal.fromText("aaaaa-aa");

    // Types
    type Position     = Types.Position;
    type Size         = Types.Size;
    type Scale        = Types.Scale;
    type KhetMetadata = Types.KhetMetadata;
    type ScreenMetadata = Types.ScreenMetadata;
    type PlayerData   = Types.PlayerData;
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

    transient let principalCompare = Compare.principalCompare;


    // **Stable Variables**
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
    var playerStore : [(Principal, PlayerData)] = [];
    var username: ?Text = null;
    // New stable fields default empty so existing canister state upgrades cleanly.
    var bannedUsersEntries : [(Principal, ())] = [];
    var mutedUsersEntries : [(Principal, ())] = [];
    var moderatorEntries : [(Principal, ())] = [];
    var screenStore : [ScreenMetadata] = [];
    var guestEntries : [(Principal, ())] = [];
    var worldLifecycle : WorldLifecycle = Types.defaultWorldLifecycle();
    var atmosphereStore : ?AtmosphereConfig = null;
    var lightStore : [WorldLight] = [];
    var behaviorStore : [ObjectBehavior] = [];
    // Empty default keeps existing worlds without interaction points compatible.
    var interactionStore : [InteractionPoint] = [];
    var portalStore : [PortalMetadata] = [];
    // Null policy means defaults so upgraded nodes stay enterable.
    var avatarPolicyStore : ?AvatarPolicy = null;
    var standardAvatarStore : [StandardAvatar] = [];
    // Empty defaults keep existing worlds without folders or custom labels.
    var outlinerFolderStore : [OutlinerFolder] = [];
    var khetSceneMetaStore : [KhetSceneMeta] = [];
    // Empty default keeps existing worlds without persistent interaction state.
    var worldStateStore : [WorldStateEntry] = [];

    // **In-Memory HashMaps**
    transient var allowedReaders = Map.fromIter<Principal, ()>(allowedReadersEntries.values(), principalCompare);
    transient var allowedWriters = Map.fromIter<Principal, ()>(allowedWritersEntries.values(), principalCompare);
    transient var khets = Map.fromIter<Text, KhetMetadata>(khetStore.values(), Text.compare);
    transient var khetPermissions = Map.fromIter<Text, ([Principal], [Principal])>(khetPermissionsEntries.values(), Text.compare);
    transient var pendingKhets = Map.fromIter<Text, KhetMetadata>(pendingKhetStore.values(), Text.compare);
    transient var hashToBlobId = Map.fromIter<Text, (Text, Bool)>(hashToBlobIdStore.values(), Text.compare);
    transient var blobStore = Map.empty<Text, [(Nat, Blob)]>();
    transient var blobMetaStore = Map.empty<Text, Nat>();
    transient var players = Map.fromIter<Principal, PlayerData>(playerStore.values(), principalCompare);
    transient var bannedUsers = Map.fromIter<Principal, ()>(bannedUsersEntries.values(), principalCompare);
    transient var mutedUsers = Map.fromIter<Principal, ()>(mutedUsersEntries.values(), principalCompare);
    transient var moderators = Map.fromIter<Principal, ()>(moderatorEntries.values(), principalCompare);
    transient var guests = Map.fromIter<Principal, ()>(guestEntries.values(), principalCompare);
    transient let worldStateRate = Map.empty<Principal, WorldState.RateBucket>();

    transient let MAX_MESSAGES = 100;

    // **Upgrade Hooks**
    system func preupgrade() {
        allowedReadersEntries := allowedReaders.entries().toArray();
        allowedWritersEntries := allowedWriters.entries().toArray();
        khetStore := khets.entries().toArray();
        pendingKhetStore := pendingKhets.entries().toArray();
        hashToBlobIdStore := hashToBlobId.entries().toArray();
        blobStoreStable := blobStore.entries().toArray(); // Save blob chunks
        blobMetaStoreStable := blobMetaStore.entries().toArray(); // Save blob metadata
        khetPermissionsEntries := khetPermissions.entries().toArray();
        playerStore := players.entries().toArray();
        bannedUsersEntries := bannedUsers.entries().toArray();
        mutedUsersEntries := mutedUsers.entries().toArray();
        moderatorEntries := moderators.entries().toArray();
        guestEntries := guests.entries().toArray();
    };

    system func postupgrade() {
        allowedReaders := Map.fromIter<Principal, ()>(allowedReadersEntries.values(), principalCompare);
        allowedWriters := Map.fromIter<Principal, ()>(allowedWritersEntries.values(), principalCompare);
        khets := Map.fromIter<Text, KhetMetadata>(khetStore.values(), Text.compare);
        pendingKhets := Map.fromIter<Text, KhetMetadata>(pendingKhetStore.values(), Text.compare);
        hashToBlobId := Map.fromIter<Text, (Text, Bool)>(hashToBlobIdStore.values(), Text.compare);
        blobStore := Map.fromIter<Text, [(Nat, Blob)]>(blobStoreStable.values(), Text.compare); // Restore chunks
        blobMetaStore := Map.fromIter<Text, Nat>(blobMetaStoreStable.values(), Text.compare); // Restore metadata
        khetPermissions := Map.fromIter<Text, ([Principal], [Principal])>(khetPermissionsEntries.values(), Text.compare);
        players := Map.fromIter<Principal, PlayerData>(playerStore.values(), principalCompare);
        bannedUsers := Map.fromIter<Principal, ()>(bannedUsersEntries.values(), principalCompare);
        mutedUsers := Map.fromIter<Principal, ()>(mutedUsersEntries.values(), principalCompare);
        moderators := Map.fromIter<Principal, ()>(moderatorEntries.values(), principalCompare);
        guests := Map.fromIter<Principal, ()>(guestEntries.values(), principalCompare);
        settleWorldLifecycle();
    };

    func canReadWorld(caller : Principal) : Bool {
        Presence.canReadWorld(owner, allowedReaders, players, bannedUsers, caller)
    };

    func canModerate(caller : Principal) : Bool {
        Access.isAdmin(owner, moderators, caller)
    };

    func canBuild(caller : Principal) : Bool {
        Access.isWriter(owner, allowedWriters, caller) or canModerate(caller)
    };

    func canInteractPersist(caller : Principal) : Bool {
        WorldState.canUpdatePersistentState(owner, allowedReaders, players, bannedUsers, guests, caller)
    };

    func dropWorldStateKhet(khetId : Text) {
        worldStateStore := WorldState.removeKhet(worldStateStore, khetId);
    };

    func livePlayerCount() : Nat {
        pruneStaleSessions();
        players.size()
    };

    func settleWorldLifecycle() {
        worldLifecycle := Presence.settledWorldLifecycle(worldLifecycle, Time.now(), livePlayerCount());
        if (switch (worldLifecycle.phase) { case (#editing) { true }; case (_) { false } }) {
            // Editing is exclusive: drop leftover live sessions after eject.
            players := Map.empty<Principal, PlayerData>();
        };
    };

    func liveJoinAllowed() : Bool {
        settleWorldLifecycle();
        Presence.worldAllowsLiveJoin(worldLifecycle, Time.now())
    };

    func dropPlayer(user : Principal) {
        players.remove(principalCompare, user);
    };

    func pruneStaleSessions() {
        let kept = Presence.pruneStalePlayers(players.entries().toArray(), Time.now());
        players := Map.fromIter<Principal, PlayerData>(kept.values(), principalCompare);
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

    // **Initialization by Administrator**
    public shared ({ caller }) func init(ownerPrincipal : Principal) : async () {
        assert (Option.isNull(owner));  // Prevent re-initialization
        // First initializer is treated as the factory (Administrator). Prefer canister callers.
        assert (caller.isCanister());
        administratorId := caller;
        owner := ?ownerPrincipal;
        allowedReaders.add(principalCompare, ownerPrincipal, ()); // Owner is always allowed
        allowedWriters.add(principalCompare, ownerPrincipal, ());
    };

    // Allow redeployed Administrator to reclaim the factory link (owner or current administrator only).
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

    // Accept cycles sent from Administrator top-ups
    public shared func acceptCycles() : async () {
        ignore Cycles.accept<system>(Cycles.available());
    };

    // Grant/revoke functions for better access control management
    public shared({ caller }) func grantReadAccess(user: Principal) : async () {
        switch (owner) { case (?own) { if (caller == own) allowedReaders.add(principalCompare, user, ()); }; case null {}; };
    };

    public shared({ caller }) func revokeReadAccess(user: Principal) : async () {
        switch (owner) { case (?own) { if (caller == own) allowedReaders.remove(principalCompare, user); }; case null {}; };
    };

    public shared({ caller }) func grantWriteAccess(user: Principal) : async () {
        switch (owner) {
            case (?own) {
                if (caller == own or caller == administratorId) {
                    allowedWriters.add(principalCompare, user, ());
                    allowedReaders.add(principalCompare, user, ());
                };
            };
            case null {};
        };
    };

    public shared({ caller }) func revokeWriteAccess(user: Principal) : async () {
        switch (owner) {
            case (?own) {
                if ((caller == own or caller == administratorId) and user != own) {
                    allowedWriters.remove(principalCompare, user);
                };
            };
            case null {};
        };
    };

    // Administrator or the owner records Admin (legacy Moderator) so kick/ban/mute can be enforced locally.
    public shared({ caller }) func setModerator(user : Principal, enabled : Bool) : async () {
        switch (owner) {
            case (?own) {
                if (caller != own and caller != administratorId) { return };
                if (user == own) { return };
                if (enabled) {
                    if (moderators.size() >= Presence.MAX_ADMINS and Option.isNull(moderators.get(principalCompare, user))) {
                        return;
                    };
                    moderators.add(principalCompare, user, ());
                    allowedWriters.add(principalCompare, user, ());
                    guests.remove(principalCompare, user);
                } else {
                    moderators.remove(principalCompare, user);
                };
            };
            case null {};
        };
    };

    public shared({ caller }) func setGuest(user : Principal, enabled : Bool) : async () {
        switch (owner) {
            case (?own) {
                if (caller != own and caller != administratorId) { return };
                if (user == own) { return };
                if (enabled) {
                    if (guests.size() >= Presence.MAX_GUESTS and Option.isNull(guests.get(principalCompare, user))) {
                        return;
                    };
                    guests.add(principalCompare, user, ());
                    allowedWriters.remove(principalCompare, user);
                    moderators.remove(principalCompare, user);
                } else {
                    guests.remove(principalCompare, user);
                };
            };
            case null {};
        };
    };

    // **Upload Functions**
    public shared ({ caller }) func initKhetUpload(khetMetadata : KhetMetadata) : async { #existing : Text; #new : Text; } {
        switch (owner) {
            case (?_own) {
                assert (canBuild(caller));
                let existing = hashToBlobId.get(Text.compare, khetMetadata.hash);
                switch (existing) {
                    case (?(blobId, true)) {
                        let gltfDataRef = (Principal.fromActor(UserNode), blobId, khetMetadata.gltfDataSize);
                        let updatedKhet = {
                            khetMetadata with gltfDataRef = ?gltfDataRef
                        };
                        khets.add(Text.compare, khetMetadata.khetId, updatedKhet);
                        return #existing(blobId);
                    };
                    case (_) {
                        let newBlobId = khetMetadata.khetId; // Using khetId as blobId for simplicity
                        hashToBlobId.add(Text.compare, khetMetadata.hash, (newBlobId, false));
                        let gltfDataRef = (Principal.fromActor(UserNode), newBlobId, khetMetadata.gltfDataSize);
                        let updatedKhet = {
                            khetMetadata with gltfDataRef = ?gltfDataRef
                        };
                        pendingKhets.add(Text.compare, khetMetadata.khetId, updatedKhet);
                        return #new(newBlobId);
                    };
                };
            };
            case null {
                assert (false); // Should not happen post-init
                return #new("");
            };
        };
    };

    public shared ({ caller }) func finalizeKhetUpload(khetId : Text, blobId : Text, totalChunks : Nat) : async ?Text {
        switch (owner) {
            case (?_own) {
                assert (canBuild(caller));
                let khetOpt = pendingKhets.get(Text.compare, khetId);
                switch (khetOpt) {
                    case (null) { return ?"Khet not found in pending store" };
                    case (?khet) {
                        switch (khet.gltfDataRef) {
                            case (null) {
                                return ?"gltfDataRef is unexpectedly null";
                            };
                            case (?ref) {
                                // Direct call. Awaiting this actor's own method would
                                // re-enter as the canister principal and fail the writer check.
                                let finalizeResult = commitBlob(blobId, ref.2, totalChunks);
                                switch (finalizeResult) {
                                    case (?error) { return ?error };
                                    case (null) {
                                        khets.add(Text.compare, khet.khetId, khet);
                                        pendingKhets.remove(Text.compare, khet.khetId);
                                        switch (hashToBlobId.get(Text.compare, khet.hash)) {
                                            case (?(existingBlobId, _)) {
                                                hashToBlobId.add(Text.compare, khet.hash, (existingBlobId, true));
                                            };
                                            case (null) {};
                                        };
                                        return null;
                                    };
                                };
                            };
                        };
                    };
                };
            };
            case null { return ?"Owner not set" };
        };
    };

    public shared ({ caller }) func abortKhetUpload(khetId : Text) : async () {
        switch (owner) {
            case (?_own) {
                assert (canBuild(caller));
                pendingKhets.remove(Text.compare, khetId);
            };
            case null {
                assert (false);
            };
        };
    };

    // **Query Functions**
    public query ({ caller }) func getKhet(khetId : Text) : async ?KhetMetadata {
        switch (owner) {
            case (?_own) {
                if (canReadWorld(caller)) {
                    return khets.get(Text.compare, khetId);
                };
                return null;
            };
            case null {
                return null;
            };
        };
    };

    public query ({ caller }) func getAllKhets() : async [KhetMetadata] {
        switch (owner) {
            case (?_own) {
                if (canReadWorld(caller)) {
                    return khets.entries().map(func((k,v)) { v }).toArray();
                };
                return [];
            };
            case null {
                return [];
            };
        };
    };

    public query ({ caller }) func getSceneObjectKhets() : async [KhetMetadata] {
        switch (owner) {
            case (?_own) {
                if (canReadWorld(caller)) {
                    let allKhets = khets.entries().toArray();
                    let filtered = allKhets.filter<(Text, KhetMetadata)>(
                        func((_, khet)) {
                            khet.khetType == "SceneObject";
                        },
                    );
                    return filtered.map<(Text, KhetMetadata), KhetMetadata>(func((_, khet)) { khet });
                };
                return [];
            };
            case null {
                return [];
            };
        };
    };

    // **Management Functions**
    public shared({ caller }) func addReader(reader: Principal) : async () {
        switch (owner) {
            case (?own) {
                if (caller == own or caller == administratorId) {
                    allowedReaders.add(principalCompare, reader, ());
                } else {
                    assert (false); // Unauthorized
                };
            };
            case null {
                assert (false); // Owner not set
            };
        };
    };

    public shared({ caller }) func addReaders(readers: [Principal]) : async () {
        switch (owner) {
            case (?own) {
                if (caller != own and caller != administratorId) {
                    assert (false);
                };
                if (readers.size() > 50) { return };
                for (reader in readers.values()) {
                    allowedReaders.add(principalCompare, reader, ());
                };
            };
            case null {
                assert (false);
            };
        };
    };

    public shared ({ caller }) func removeReader(reader : Principal) : async () {
        switch (owner) {
            case (?_own) {
                if (not Identity.canManageReaders(owner, administratorId, caller)) {
                    assert (false); // Unauthorized
                };
                allowedReaders.remove(principalCompare, reader);
            };
            case null {
                assert (false);
            };
        };
    };

    public shared ({ caller }) func removeKhet(khetId : Text) : async () {
        switch (owner) {
            case (?_own) {
                assert (canBuild(caller));
                khets.remove(Text.compare, khetId);   // Remove from the khets HashMap
                pendingKhets.remove(Text.compare, khetId); // Clean up any pending Khet with this ID
                dropWorldStateKhet(khetId);
            };
            case null {
                assert (false); // Should not happen post-initialization
            };
        };
    };

    public shared ({ caller }) func clearAllKhets() : async () {
        switch (owner) {
            case (?own) {
                assert (caller == own);
                khets := Map.empty<Text, KhetMetadata>();
                pendingKhets := Map.empty<Text, KhetMetadata>();
                hashToBlobId := Map.empty<Text, (Text, Bool)>();
                worldStateStore := [];
            };
            case null {
                assert (false);
            };
        };
    };

    // Store a chunk of a blob's data (owner or writers only)
    public shared ({ caller }) func storeBlobChunk(blobId : Text, chunkIndex : Nat, chunkData : Blob) : async () {
        assert (Access.isWriter(owner, allowedWriters, caller));
        assert (Presence.blobChunkAllowed(blobId, chunkIndex, chunkData.size()));
        let existingChunks = blobStore.get(Text.compare, blobId).get([]); // Get existing chunks or empty array
        if (Presence.hasChunkIndex(existingChunks, chunkIndex)) {
            return; // Retry of an already stored chunk: skip a redundant write.
        };
        let newChunks = Array.tabulate(existingChunks.size() + 1, func(i) : (Nat, Blob) = if (i < existingChunks.size()) existingChunks[i] else (chunkIndex, chunkData)); // Append new chunk
        blobStore.add(Text.compare, blobId, newChunks); // Update blob storage
    };

    // Verify chunk count and record total size. Caller is already authorized.
    func commitBlob(blobId : Text, totalSize : Nat, totalChunks : Nat) : ?Text {
        switch (blobStore.get(Text.compare, blobId)) {
            case (null) {
                ?("No chunks found for blobId: " # blobId)
            };
            case (?chunks) {
                if (chunks.size() != totalChunks) {
                    return ?("Missing chunks for blobId: " # blobId # ". Expected " # totalChunks.toText() # ", got " # chunks.size().toText());
                };
                var actualSize : Nat = 0;
                for ((_, chunk) in chunks.values()) {
                    actualSize += chunk.size();
                };
                if (actualSize != totalSize) {
                    return ?("Size mismatch for blobId: " # blobId # ". Expected " # totalSize.toText() # ", got " # actualSize.toText());
                };
                blobMetaStore.add(Text.compare, blobId, totalSize);
                null
            };
        };
    };

    // Finalize a blob by verifying chunk count and recording its total size
    public shared ({ caller }) func finalizeBlob(blobId : Text, totalSize : Nat, totalChunks : Nat) : async ?Text {
        if (not Access.isWriter(owner, allowedWriters, caller)) {
            return ?"Unauthorized";
        };
        commitBlob(blobId, totalSize, totalChunks)
    };

    // Query function to retrieve a specific chunk of a blob
    public query ({ caller }) func getBlobChunk(blobId : Text, chunkIndex : Nat) : async ?Blob {
        if (not canReadWorld(caller)) {
            return null;
        };
        switch (blobStore.get(Text.compare, blobId)) {
            case (null) { null }; // No blob found
            case (?chunks) {
                let chunkOpt = chunks.find<(Nat, Blob)>(func(chunk) { chunk.0 == chunkIndex });
                switch (chunkOpt) {
                    case (null) { null }; // Chunk not found
                    case (?(_, chunkData)) { ?chunkData }; // Return chunk data
                };
            };
        };
    };

    // Query function to get the total size of a blob
    public query ({ caller }) func getBlobSize(blobId : Text) : async ?Nat {
        if (not canReadWorld(caller)) {
            return null;
        };
        blobMetaStore.get(Text.compare, blobId) // Return size if found, otherwise null
    };

    // Delete a blob and its metadata
    public shared ({ caller }) func deleteBlob(blobId : Text) : async () {
        assert (Access.isWriter(owner, allowedWriters, caller));
        blobStore.remove(Text.compare, blobId); // Remove chunks
        blobMetaStore.remove(Text.compare, blobId); // Remove metadata
    };

    // Clear all blobs and metadata from storage
    public shared ({ caller }) func clearBlobs() : async () {
        assert (Access.isOwner(owner, caller));
        blobStore := Map.empty<Text, [(Nat, Blob)]>(); // Reset chunk storage
        blobMetaStore := Map.empty<Text, Nat>(); // Reset metadata storage
    };

    // Join Session: Register a player after ban and access checks.
    public shared ({ caller }) func joinSession() : async Principal {
        pruneStaleSessions();
        // Local allow-list / owner checks avoid an inter-canister hop when the answer is already here.
        let locallyAllowed = Access.isOwner(owner, caller) or Access.isReader(owner, allowedReaders, caller);
        let allowedByAdministrator = if (locallyAllowed) { false } else { await administratorAllows(caller) };
        assert (liveJoinAllowed());
        assert (Presence.canJoinSession(owner, bannedUsers, allowedReaders, caller, allowedByAdministrator or locallyAllowed));
        let playerData = {
            principal = caller;
            position = (0.0, 0.0, 0.0);
            signalingMessages = [];
            lastUpdate = Time.now();
        };
        players.add(principalCompare, caller, playerData);
        return caller;
    };

    // Leave Session: Remove a player
    public shared ({ caller }) func leaveSession() : async () {
        players.remove(principalCompare, caller);
        pruneStaleSessions();
        settleWorldLifecycle();
    };

    public query ({ caller }) func getSessionPlayers() : async [Types.SessionPlayer] {
        if (not canModerate(caller) and Option.isNull(players.get(principalCompare, caller))) {
            return [];
        };
        Iter.toArray<Types.SessionPlayer>(
            players.entries().map<(Principal, PlayerData), Types.SessionPlayer>(
                func ((principal, data) : (Principal, PlayerData)) : Types.SessionPlayer {
                    {
                        principal;
                        position = data.position;
                        lastUpdate = data.lastUpdate;
                    }
                }
            )
        )
    };

    public query ({ caller }) func getBannedUsers() : async [Principal] {
        if (not canModerate(caller)) { return [] };
        bannedUsers.keys().toArray()
    };

    public query ({ caller }) func getMutedUsers() : async [Principal] {
        if (not canModerate(caller) and Option.isNull(players.get(principalCompare, caller))) {
            return [];
        };
        mutedUsers.keys().toArray()
    };

    public shared ({ caller }) func kickUser(user : Principal) : async Result.Result<(), Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        switch (owner) {
            case (?own) { if (user == own) { return #err("Cannot kick the node owner") } };
            case null { return #err("Owner not set") };
        };
        dropPlayer(user);
        #ok(())
    };

    public shared ({ caller }) func banUser(user : Principal) : async Result.Result<(), Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        switch (owner) {
            case (?own) { if (user == own) { return #err("Cannot ban the node owner") } };
            case null { return #err("Owner not set") };
        };
        if (bannedUsers.size() >= Presence.MAX_BANNED_USERS and Option.isNull(bannedUsers.get(principalCompare, user))) {
            return #err("Ban list is full");
        };
        bannedUsers.add(principalCompare, user, ());
        dropPlayer(user);
        #ok(())
    };

    public shared ({ caller }) func unbanUser(user : Principal) : async Result.Result<(), Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        bannedUsers.remove(principalCompare, user);
        #ok(())
    };

    public shared ({ caller }) func muteUser(user : Principal) : async Result.Result<(), Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        switch (owner) {
            case (?own) { if (user == own) { return #err("Cannot mute the node owner") } };
            case null { return #err("Owner not set") };
        };
        if (mutedUsers.size() >= Presence.MAX_MUTED_USERS and Option.isNull(mutedUsers.get(principalCompare, user))) {
            return #err("Mute list is full");
        };
        mutedUsers.add(principalCompare, user, ());
        #ok(())
    };

    public shared ({ caller }) func unmuteUser(user : Principal) : async Result.Result<(), Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        mutedUsers.remove(principalCompare, user);
        #ok(())
    };

    // Update Position: Receive player positions
    public shared ({ caller }) func updatePosition(pos: Position) : async () {
        pruneStaleSessions();
        switch (players.get(principalCompare, caller)) {
            case (?player) {
                let now = Time.now();
                if (Presence.shouldSkipPositionWrite(player.position, pos, player.lastUpdate, now)) {
                    return;
                };
                let updatedPlayer = {
                    principal = player.principal;
                    position = pos;
                    signalingMessages = player.signalingMessages;
                    lastUpdate = now;
                };
                players.add(principalCompare, caller, updatedPlayer);
            };
            case null {};
        };
    };

    // Get All Player Positions: Query positions
    public query ({ caller }) func getAllPlayerPositions() : async [(Principal, Position)] {
        if (Presence.canReadPositions(owner, allowedReaders, players, caller) and not Presence.isBanned(bannedUsers, caller)) {
            Iter.toArray<(Principal, Position)>(
                players.entries().map<(Principal, PlayerData), (Principal, Position)>(
                    func (entry: (Principal, PlayerData)) : (Principal, Position) {
                        let (p, d) = entry;
                        (p, d.position)
                    }
                )
            )
        } else { [] };
    };

    // Signaling Messages: Facilitate WebRTC P2P connections
    public shared ({ caller }) func sendSignalingMessage(to: Principal, message: Text) : async () {
        if (not Presence.signalingTextAllowed(message)) { return };
        if (Option.isNull(players.get(principalCompare, caller))) { return };
        switch (players.get(principalCompare, to)) {
            case (?recipient) {
                let appended = Array.tabulate(recipient.signalingMessages.size() + 1, func(i) : (Principal, Text) = if (i < recipient.signalingMessages.size()) recipient.signalingMessages[i] else (caller, message));
                let updatedPlayer = {
                    principal = recipient.principal;
                    position = recipient.position;
                    signalingMessages = Presence.boundSignalingMessages(appended);
                    lastUpdate = recipient.lastUpdate;
                };
                players.add(principalCompare, to, updatedPlayer);
            };
            case null {};
        };
    };

    public query ({ caller }) func getSignalingMessages() : async [(Principal, Text)] {
        switch (players.get(principalCompare, caller)) {
            case (?player) { player.signalingMessages };
            case null { [] };
        };
    };

    // Update Khet Metadata: writers (node or per-khet) only
    public shared ({ caller }) func updateKhetMetadata(khetId: Text, newMetadata: KhetMetadata) : async Result.Result<(), Text> {
        switch (khets.get(Text.compare, khetId)) {
            case (?_) {
                let khetWriters = switch (khetPermissions.get(Text.compare, khetId)) {
                    case (?(_, writers)) { ?writers };
                    case null { null };
                };
                if (not Access.canWriteKhet(owner, allowedWriters, khetWriters, caller)) {
                    return #err("Unauthorized");
                };
                khets.add(Text.compare, khetId, newMetadata);
                return #ok(());
            };
            case null { return #err("Khet not found") };
        };
    };

    // NEW: Per-khet permissions
    public shared({ caller }) func updateKhetPermission(khetId: Text, allowedReadersList: [Principal], allowedWritersList: [Principal]) : async Result.Result<(), Text> {
        switch (owner) {
        case (?own) { if (caller != own) return #err("Only owner"); };
        case null { return #err("Owner not set"); };
        };
        khetPermissions.add(Text.compare, khetId, (allowedReadersList, allowedWritersList));
        #ok(());
    };

    // Filtered khets query (same access rules as getAllKhets)
    public query({ caller }) func getKhetsByType(khetType: Text, _includePrivate: Bool) : async [KhetMetadata] {
        if (not canReadWorld(caller)) {
            return [];
        };
        khets.entries().map(func((_, v)) { v }).toArray().filter(
            func(k : KhetMetadata) : Bool { k.khetType == khetType }
        )
    };

    // NEW: delete + basic backup
    public shared({ caller }) func deleteKhet(khetId: Text) : async () {
        switch (owner) { 
            case (?_own) { 
                if (canBuild(caller)) { 
                    khets.remove(Text.compare, khetId); 
                    pendingKhets.remove(Text.compare, khetId);
                    khetSceneMetaStore := khetSceneMetaStore.filter(func(meta) { meta.khetId != khetId });
                    dropWorldStateKhet(khetId); 
                }; 
            }; 
            case null {}; 
        };
    };

    public query({ caller }) func backupKhets() : async Text {
        switch (owner) { 
            case (?own) { 
                if (caller == own) { 
                    return debug_show(khets.entries().toArray()); 
                } else {
                    return "";   // or "Unauthorized" if you prefer
                }; 
            }; 
            case null { 
                return ""; 
            }; 
        };
    };

    // Cycle & storage exposure
    public query func getCyclesBalance() : async Nat {
        Cycles.balance();
    };

    public query func getStorageUsage() : async Nat {  // rough
        // You can improve this with stable var size tracking if needed
        0;
    };

    // Set username (only owner)
    public shared({ caller }) func setUsername(newName: Text) : async Result.Result<(), Text> {
        let own = switch (owner) {
            case (?o) { o };
            case null { return #err("Owner not set"); };
        };

        if (caller != own) return #err("Only owner can set username");

        // Call Administrator to check uniqueness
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

    // Get username (query)
    public query ({ caller }) func getUsername() : async ?Text {
        switch (owner) {
            case (?own) {
                if (caller == own) return username;
                return null;
            };
            case null { return null };
        };
    };

    // Get Nearby Players: Identify the 5 closest players
    public query ({ caller }) func getNearbyPlayers(count: Nat) : async [Principal] {
        let limit = Presence.nearbyCount(count);
        switch (players.get(principalCompare, caller)) {
            case (?callerData) {
                let distances = Iter.toArray<(Principal, Float)>(
                    players.entries().map<(Principal, PlayerData), (Principal, Float)>(
                        func (entry: (Principal, PlayerData)) : (Principal, Float) {
                            let (p, d) = entry;
                            if (p == caller) {
                                (p, 0.0)
                            } else {
                                let dx = d.position.0 - callerData.position.0;
                                let dy = d.position.1 - callerData.position.1;
                                let dz = d.position.2 - callerData.position.2;
                                (p, Float.sqrt(dx * dx + dy * dy + dz * dz))
                            }
                        }
                    )
                );
                let sorted = distances.sort(func (a: (Principal, Float), b: (Principal, Float)) : Order.Order {
                    Float.compare(a.1, b.1)
                });
                let topN = Array.tabulate(Nat.min(limit + 1, sorted.size()), func(i) = sorted[i]);
                topN.filterMap(func ((p, _): (Principal, Float)) : ?Principal {
                    if (p == caller) { null } else { ?p }
                })
            };
            case null { [] };
        };
    };

    // Store new Chat message into Array (session participants / readers only)
    public shared ({ caller }) func sendChatMessage(message: Message) : async () {
        assert (not Access.isGuest(guests, caller));
        assert (Presence.canSendChat(owner, allowedReaders, players, bannedUsers, mutedUsers, caller));
        assert (Presence.chatTextAllowed(message.text));
        let stamped : Message = {
            sender = caller.toText();
            text = message.text;
            timestamp = Time.now();
        };
        messages := Array.tabulate(messages.size() + 1, func(i : Nat) : Message { if (i == 0) stamped else messages[i - 1] });
        if (messages.size() > MAX_MESSAGES) {
            messages := Array.tabulate(Nat.min(MAX_MESSAGES, messages.size()), func(i : Nat) : Message { messages[i] });
        };
    };

    // Query function to get the last 100 chat messages
    public query ({ caller }) func getChatHistory() : async [Message] {
        if (not canReadWorld(caller)) {
            return [];
        };
        messages;
    };

    func screenUrlAllowed(url : Text) : Bool {
        if (url.size() == 0 or url.size() > 2048) { return false };
        if (url.startsWith(#text "https://")) { return true };
        url.startsWith(#text "http://localhost")
            or url.startsWith(#text "http://127.0.0.1")
            or url.startsWith(#text "http://[::1]")
    };

    func screenModeAllowed(mode : Text) : Bool {
        mode == "auto" or mode == "video" or mode == "webpage"
    };

    // Lightweight in-world screen metadata. Media itself never enters the canister.
    public query ({ caller }) func getAllScreens() : async [ScreenMetadata] {
        if (not canReadWorld(caller)) {
            return [];
        };
        screenStore;
    };

    public shared ({ caller }) func setScreens(screens : [ScreenMetadata]) : async Result.Result<(), Text> {
        if (not Access.isWriter(owner, allowedWriters, caller)) {
            return #err("Unauthorized");
        };
        if (screens.size() > 32) {
            return #err("Too many screens");
        };
        for (screen in screens.values()) {
            if (screen.screenId.size() == 0 or screen.screenId.size() > 80) {
                return #err("Invalid screen id");
            };
            if (not screenUrlAllowed(screen.url)) {
                return #err("Invalid screen URL");
            };
            if (not screenModeAllowed(screen.mode)) {
                return #err("Invalid screen mode");
            };
            if (screen.title.size() > 80) {
                return #err("Screen title is too long");
            };
        };
        screenStore := screens;
        #ok(())
    };

    func atmosphereAllowed(config : AtmosphereConfig) : Bool {
        config.skyPreset.size() > 0 and config.skyPreset.size() <= 24
            and config.horizonShell.size() <= 24
            and config.zenith.size() <= 16
            and config.horizon.size() <= 16
            and config.ground.size() <= 16
    };

    func lightAllowed(light : WorldLight) : Bool {
        light.lightId.size() > 0 and light.lightId.size() <= 80
            and (light.kind == "point" or light.kind == "spot")
            and light.fixture.size() <= 32
            and light.color.size() <= 16
    };

    public query ({ caller }) func getAtmosphere() : async ?AtmosphereConfig {
        if (not canReadWorld(caller)) { return null };
        atmosphereStore
    };

    public shared ({ caller }) func setAtmosphere(config : AtmosphereConfig) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (not atmosphereAllowed(config)) { return #err("Invalid atmosphere") };
        atmosphereStore := ?config;
        #ok(())
    };

    public query ({ caller }) func getWorldLights() : async [WorldLight] {
        if (not canReadWorld(caller)) { return [] };
        lightStore
    };

    public shared ({ caller }) func setWorldLights(lights : [WorldLight]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (lights.size() > 16) { return #err("Too many lights") };
        for (light in lights.values()) {
            if (not lightAllowed(light)) { return #err("Invalid light") };
        };
        lightStore := lights;
        #ok(())
    };

    public query ({ caller }) func getOutlinerFolders() : async [OutlinerFolder] {
        if (not canReadWorld(caller)) { return [] };
        outlinerFolderStore
    };

    public shared ({ caller }) func setOutlinerFolders(folders : [OutlinerFolder]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (folders.size() > 128) { return #err("Too many folders") };
        for (folder in folders.values()) {
            if (not Types.outlinerFolderAllowed(folder)) { return #err("Invalid folder") };
        };
        outlinerFolderStore := folders;
        #ok(())
    };

    public query ({ caller }) func getKhetSceneMeta() : async [KhetSceneMeta] {
        if (not canReadWorld(caller)) { return [] };
        khetSceneMetaStore
    };

    public shared ({ caller }) func setKhetSceneMeta(entries : [KhetSceneMeta]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (entries.size() > 512) { return #err("Too many scene labels") };
        for (entry in entries.values()) {
            if (not Types.khetSceneMetaAllowed(entry)) { return #err("Invalid scene label") };
        };
        khetSceneMetaStore := entries;
        #ok(())
    };

    func behaviorAllowed(behavior : ObjectBehavior) : Bool {
        behavior.khetId.size() > 0 and behavior.khetId.size() <= 80
            and (behavior.kind == "door" or behavior.kind == "light_switch" or behavior.kind == "seat" or behavior.kind == "teleport_pad" or behavior.kind == "info_sign")
            and behavior.title.size() <= 80
            and behavior.body.size() <= 400
            and behavior.lightIds.size() <= 16
    };

    public query ({ caller }) func getObjectBehaviors() : async [ObjectBehavior] {
        if (not canReadWorld(caller)) { return [] };
        behaviorStore
    };

    public shared ({ caller }) func setObjectBehaviors(behaviors : [ObjectBehavior]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (behaviors.size() > 64) { return #err("Too many behaviors") };
        for (behavior in behaviors.values()) {
            if (not behaviorAllowed(behavior)) { return #err("Invalid behavior") };
        };
        behaviorStore := behaviors;
        #ok(())
    };

    public query ({ caller }) func getInteractionPoints() : async [InteractionPoint] {
        if (not canReadWorld(caller)) { return [] };
        interactionStore
    };

    public shared ({ caller }) func setInteractionPoints(points : [InteractionPoint]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (points.size() > 128) { return #err("Too many interaction points") };
        for (point in points.values()) {
            if (not Types.interactionPointAllowed(point)) { return #err("Invalid interaction point") };
        };
        interactionStore := points;
        #ok(())
    };

    public query ({ caller }) func getWorldState() : async [WorldStateEntry] {
        if (not canReadWorld(caller)) { return [] };
        worldStateStore
    };

    public shared ({ caller }) func setWorldStateBatch(entries : [WorldStateEntry]) : async Result.Result<(), Text> {
        if (not canInteractPersist(caller)) { return #err("Unauthorized") };
        let now = Time.now();
        let current = switch (worldStateRate.get(principalCompare, caller)) {
            case (?bucket) { bucket };
            case null { WorldState.defaultRateBucket(now) };
        };
        switch (WorldState.consumeRateToken(current, now)) {
            case null { return #err("Rate limited") };
            case (?nextBucket) { worldStateRate.add(principalCompare, caller, nextBucket) };
        };
        switch (WorldState.mergeBatch(worldStateStore, entries, now)) {
            case (#err(message)) { #err(message) };
            case (#ok(next)) {
                worldStateStore := next;
                #ok(())
            };
        }
    };

    public shared ({ caller }) func resetWorldState() : async Result.Result<(), Text> {
        if (not WorldState.canResetWorldState(owner, allowedWriters, moderators, caller)) {
            return #err("Unauthorized");
        };
        worldStateStore := [];
        #ok(())
    };

    public shared ({ caller }) func deleteWorldState(khetId : Text) : async Result.Result<(), Text> {
        if (not WorldState.canResetWorldState(owner, allowedWriters, moderators, caller)) {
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
        if (avatars.size() > 16) { return #err("Too many standard avatars") };
        for (avatar in avatars.values()) {
            if (not Types.standardAvatarAllowed(avatar)) { return #err("Invalid standard avatar") };
        };
        standardAvatarStore := avatars;
        #ok(())
    };

    public query ({ caller }) func getPortals() : async [PortalMetadata] {
        if (not canReadWorld(caller)) { return [] };
        portalStore
    };

    public shared ({ caller }) func setPortals(portals : [PortalMetadata]) : async Result.Result<(), Text> {
        if (not canBuild(caller)) { return #err("Unauthorized") };
        if (portals.size() > 32) { return #err("Too many portals") };
        for (portal in portals.values()) {
            if (portal.portalId.size() == 0 or portal.portalId.size() > 80) { return #err("Invalid portal") };
            if (portal.mode != "door" and portal.mode != "barrier") { return #err("Invalid portal mode") };
            if (portal.destinationMode != "fixed" and portal.destinationMode != "dialable") { return #err("Invalid destination mode") };
            switch (portal.targetPortalId) {
                case (?id) { if (id.size() > 80) { return #err("Invalid portal") } };
                case null {};
            };
        };
        portalStore := portals;
        #ok(())
    };

    public query func getWorldLifecycle() : async WorldLifecycle {
        Presence.settledWorldLifecycle(worldLifecycle, Time.now(), players.size())
    };

    public query ({ caller }) func getLivePlayerCount() : async Nat {
        if (not canModerate(caller) and not canBuild(caller)) { return 0 };
        players.size()
    };

    public shared ({ caller }) func beginWorldEject(graceNs : Int) : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        if (not Presence.ejectGraceAllowed(graceNs)) { return #err("Grace period must be 1 second to 60 minutes") };
        settleWorldLifecycle();
        if (livePlayerCount() == 0) {
            worldLifecycle := { phase = #editing; ejectAt = 0 };
            return #ok(worldLifecycle);
        };
        worldLifecycle := { phase = #ejecting; ejectAt = Time.now() + graceNs };
        #ok(worldLifecycle)
    };

    public shared ({ caller }) func flagWorldEditing() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        settleWorldLifecycle();
        if (livePlayerCount() > 0) {
            return #err("Live visitors are still in this world");
        };
        worldLifecycle := { phase = #editing; ejectAt = 0 };
        players := Map.empty<Principal, PlayerData>();
        #ok(worldLifecycle)
    };

    public shared ({ caller }) func flagWorldLive() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        worldLifecycle := Types.defaultWorldLifecycle();
        #ok(worldLifecycle)
    };

    public shared ({ caller }) func completeWorldEject() : async Result.Result<WorldLifecycle, Text> {
        if (not canModerate(caller)) { return #err("Unauthorized") };
        settleWorldLifecycle();
        switch (worldLifecycle.phase) {
            case (#ejecting) {
                if (Time.now() < worldLifecycle.ejectAt and livePlayerCount() > 0) {
                    return #err("Grace period is still running");
                };
            };
            case (#editing) { return #ok(worldLifecycle) };
            case (#live) { return #err("World is live") };
        };
        players := Map.empty<Principal, PlayerData>();
        worldLifecycle := { phase = #editing; ejectAt = 0 };
        #ok(worldLifecycle)
    };
};