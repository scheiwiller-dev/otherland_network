/// Shared Candid-facing and stable-storage types for Administrator and UserNode.
/// Optional fields and empty-store defaults exist so canister upgrades stay
/// compatible with worlds saved before later scene features landed.
import Principal "mo:core/Principal";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Float "mo:core/Float";
import Blob "mo:core/Blob";

module {
  public let MAX_KHET_ID : Nat = 80;
  public let MAX_KHET_TYPE : Nat = 40;
  public let MAX_KHET_HASH : Nat = 128;
  public let MAX_KHET_CODE : Nat = 16_384;
  public let MAX_KHET_ANIMATIONS : Nat = 32;
  public let MAX_KHET_TEXTURES : Nat = 16;
  public let MAX_TEXTURE_NAME : Nat = 40;
  public let MAX_TEXTURE_BYTES : Nat = 256_000;
  public let MAX_KHETS : Nat = 512;
  public let MAX_KHET_ACL : Nat = 50;
  public let MAX_PRESENCE_TITLE : Nat = 80;
  public let WORLD_COORD_LIMIT : Float = 1_000_000.0;

  public type Position = (Float, Float, Float);
  public type Size     = (Float, Float, Float);
  public type Scale    = (Float, Float, Float);
  public type Rotation = (Float, Float, Float); // Euler radians (rx, ry, rz)

  public type AtmosphereConfig = {
    skyPreset : Text;
    zenith : Text;
    horizon : Text;
    ground : Text;
    sunAzimuth : Float;
    sunElevation : Float;
    sunColor : Text;
    sunIntensity : Float;
    ambientColor : Text;
    ambientIntensity : Float;
    hemisphereSky : Text;
    hemisphereGround : Text;
    hemisphereIntensity : Float;
    fogEnabled : Bool;
    fogColor : Text;
    fogDensity : Float;
    fogNear : Float;
    fogFar : Float;
    horizonShell : Text;
  };

  public type WorldLight = {
    lightId : Text;
    kind : Text;
    fixture : Text;
    position : Position;
    rotation : Rotation;
    color : Text;
    intensity : Float;
    distance : Float;
    angle : Float;
    penumbra : Float;
    castShadow : Bool;
    emissive : Text;
    group : Text;
  };

  public func defaultAtmosphere() : AtmosphereConfig {
    {
      skyPreset = "day";
      zenith = "#3d8ec9";
      horizon = "#c5e4f3";
      ground = "#8ea37a";
      sunAzimuth = 35.0;
      sunElevation = 52.0;
      sunColor = "#ffffff";
      sunIntensity = 1.0;
      ambientColor = "#ffffff";
      ambientIntensity = 1.0;
      hemisphereSky = "#9fd0ef";
      hemisphereGround = "#6f8f62";
      hemisphereIntensity = 0.35;
      fogEnabled = false;
      fogColor = "#c5e4f3";
      fogDensity = 0.018;
      fogNear = 8.0;
      fogFar = 42.0;
      horizonShell = "none";
    }
  };

  public type ObjectBehavior = {
    khetId : Text;
    kind : Text;
    doorMotion : Text;
    autoCloseMs : Float;
    lightIds : [Text];
    lightGroup : Text;
    seatHeight : Float;
    seatFacing : Float;
    targetPosition : Position;
    targetRotation : Rotation;
    title : Text;
    body : Text;
    trigger : Text;
  };

  // Unified interaction points. Empty store keeps worlds saved before this
  // feature fully compatible; clients may also migrate ObjectBehavior rows.
  public type InteractionPoint = {
    id : Text;
    khetId : Text;
    prompt : Text;
    localOffset : Position;
    range : Float;
    trigger : Text;
    actionKind : Text;
    behaviorType : Text;
    doorMotion : Text;
    autoCloseMs : Float;
    lightIds : [Text];
    lightGroup : Text;
    seatHeight : Float;
    seatFacing : Float;
    targetPosition : Position;
    targetRotation : Rotation;
    title : Text;
    body : Text;
    behaviorTrigger : Text;
    targetKhetId : Text;
    targetGroup : Text;
    event : Text;
    handler : Text;
    payloadJson : Text;
    // Optional so existing interaction-point records upgrade cleanly.
    // Missing / null means ephemeral PeerJS-only state.
    persistState : ?Bool;
  };

  public func interactionPointAllowed(point : InteractionPoint) : Bool {
    (point.id.size() > 0 and point.id.size() <= 40)
      and (point.khetId.size() > 0 and point.khetId.size() <= 80)
      and (point.prompt.size() <= 80)
      and (point.range >= 0.5 and point.range <= 15.0)
      and (point.trigger == "use" or point.trigger == "proximity_enter" or point.trigger == "proximity_exit")
      and (point.actionKind == "behavior" or point.actionKind == "emit" or point.actionKind == "script")
      and point.lightIds.size() <= 16
      and point.payloadJson.size() <= 800
      and point.event.size() <= 80
      and point.handler.size() <= 80
  };

  public type PortalMetadata = {
    portalId : Text;
    mode : Text;
    destinationMode : Text;
    position : Position;
    rotation : Rotation;
    openRange : Float;
    closeRange : Float;
    linkedPortalId : Text;
    targetNodeId : Text;
    // Optional so existing stable portal records upgrade cleanly.
    targetPortalId : ?Text;
    destinationLabel : Text;
    windowWidth : Float;
    windowHeight : Float;
    windowOffset : Position;
    hostKhetId : Text;
  };

  public type ScreenMetadata = {
    screenId    : Text;
    url         : Text;
    mode        : Text;
    title       : Text;
    aspect      : Text;
    position    : Position;
    rotation    : Rotation;
    scale       : Scale;
    muted       : Bool;
    loopVideo   : Bool;
    autoplay    : Bool;
    interactive : Bool;
  };

  public type KhetMetadata = {
    khetId         : Text;
    khetType       : Text;
    gltfDataSize   : Nat;
    gltfDataRef    : ?(Principal, Text, Nat); // (storageCanisterId, blobId, size)
    position       : Position;
    originalSize   : Size;
    scale          : Scale;
    rotation       : ?Rotation; // null / absent means (0, 0, 0) for existing khets
    textures       : ?[(Text, Blob)];
    animations     : ?[Text];
    code           : ?Text;
    hash           : Text;
  };

  // Scene outliner folders. Empty parentId means a root folder.
  public type OutlinerFolder = {
    folderId  : Text;
    name      : Text;
    parentId  : Text;
    collapsed : Bool;
  };

  // Per-khet editor label and folder assignment. Missing entries stay compatible
  // with worlds saved before labels and folders existed.
  public type KhetSceneMeta = {
    khetId      : Text;
    customLabel : Text;
    folderId    : Text;
  };

  // Compact living-world snapshot for one khet. Empty store keeps worlds
  // saved before persistent interaction state fully compatible.
  public type WorldStateEntry = {
    khetId : Text;
    luminosity : ?Float;
    emissiveColor : ?Text;
    open : ?Bool;
    visible : ?Bool;
    lightOn : ?Bool;
    customVars : [(Text, Text)];
    updatedAt : Int;
  };

  public func persistStateEnabled(flag : ?Bool) : Bool {
    switch (flag) {
      case (?value) { value };
      case null { false };
    }
  };

  public func rotationOrZero(rotation : ?Rotation) : Rotation {
    switch (rotation) {
      case (?value) { value };
      case null { (0.0, 0.0, 0.0) };
    };
  };

  // Extended types for permissions and status
  public type NodeStatus = {
    canisterId : Principal;
    isPublic   : Bool;
    cycles     : Nat;
  };

  public type PlayerData = {
    principal         : Principal;
    position          : Position;
    signalingMessages : [(Principal, Text)];
    lastUpdate        : Int;
  };

  public type Message = {
    sender    : Text;
    text      : Text;
    timestamp : Int;
  };

  public type AuditLogEntry = {
    timestamp : Int;
    user      : Principal;
    action    : Text;
    details   : Text;
  };

  public type Invitation = {
    inviter    : Principal;
    expiration : Int;
  };

  public type FriendRequest = {
    from    : Principal;
    to      : Principal;
    timestamp : Int;
  };

  public type NodeAccessMode = {
    #public_;
    #friends;
    #allowlist;
  };

  public type NodeAccessRequest = {
    from      : Principal;
    owner     : Principal;
    timestamp : Int;
  };

  // Public 5-tier node roles. Owner is implicit for the node principal.
  public type NodeRole = {
    #owner;
    #admin;
    #builder;
    #user;
    #guest;
  };

  // Stable storage keeps legacy tags so upgrades from #visitor / #moderator
  // stay subtype-compatible. postupgrade maps them onto NodeRole.
  public type StoredNodeRole = {
    #visitor;
    #moderator;
    #owner;
    #admin;
    #builder;
    #user;
    #guest;
  };

  public func migrateNodeRole(role : StoredNodeRole) : NodeRole {
    switch (role) {
      case (#visitor) { #user };
      case (#moderator) { #admin };
      case (#owner) { #owner };
      case (#admin) { #admin };
      case (#builder) { #builder };
      case (#user) { #user };
      case (#guest) { #guest };
    }
  };

  public func storeNodeRole(role : NodeRole) : StoredNodeRole {
    switch (role) {
      case (#owner) { #owner };
      case (#admin) { #admin };
      case (#builder) { #builder };
      case (#user) { #user };
      case (#guest) { #guest };
    }
  };

  public type WorldPhase = {
    #live;
    #ejecting;
    #editing;
  };

  public type WorldLifecycle = {
    phase : WorldPhase;
    ejectAt : Int;
  };

  public func defaultWorldLifecycle() : WorldLifecycle {
    { phase = #live; ejectAt = 0 }
  };

  public type PresenceStatus = {
    #online;
    #away;
    #offline;
  };

  public type PresenceWorldKind = {
    #treehouse;
    #node;
    #menu;
  };

  public type PresenceWorld = {
    kind   : PresenceWorldKind;
    nodeId : ?Principal;
    owner  : ?Principal;
    title  : Text;
  };

  public type FriendPresence = {
    friend   : Principal;
    lastSeen : Int;
    status   : PresenceStatus;
    world    : ?PresenceWorld;
  };

  public type TreehouseHost = {
    peerId : Text;
    open   : Bool;
  };

  public type FriendTreehouse = {
    friend : Principal;
    host   : TreehouseHost;
  };

  public type SessionPlayer = {
    principal  : Principal;
    position   : Position;
    lastUpdate : Int;
  };

  public type CanisterDetails = {
    canisterId : Principal;
    owner      : Principal;
    username   : Text;
    isPublic   : Bool;
    cycles     : ?Nat; // Always null on the 0-cycle listing query; owners fetch cycles separately
    title      : ?Text; // Owner-chosen name, null when unset
    autoUpgrade : Bool; // Owner opt-in for WASM publishes; default false
  };

  // Typed domain errors for UserNode mutators. Permanent variants are not retried by the client.
  public type NodeError = {
    #unauthorized;
    #notFound;
    #limitReached;
    #invalidInput;
    #conflict;
    #internal : Text;
  };

  public type KhetUpload = {
    #existing : Text;
    #new : Text;
  };

  public type KhetBackup = {
    khets : [KhetMetadata];
  };

  public type DirectoryPage<T> = {
    items : [T];
    total : Nat;
    offset : Nat;
    limit : Nat;
    hasMore : Bool;
  };

  public type AvatarPolicy = {
    mode : Text;
    allowViewerOnly : Bool;
  };

  public type StandardAvatar = {
    avatarId : Text;
    name : Text;
    libraryId : Text;
    hash : Text;
    khetId : Text;
  };

  public func defaultAvatarPolicy() : AvatarPolicy {
    { mode = "allow_custom"; allowViewerOnly = true }
  };

  public func avatarModeAllowed(mode : Text) : Bool {
    mode == "allow_custom" or mode == "world_only"
  };

  public func avatarPolicyAllowed(policy : AvatarPolicy) : Bool {
    avatarModeAllowed(policy.mode)
  };

  public func standardAvatarAllowed(avatar : StandardAvatar) : Bool {
    avatar.avatarId.size() > 0 and avatar.avatarId.size() <= 80
      and avatar.name.size() <= 48
      and avatar.libraryId.size() <= 80
      and avatar.hash.size() <= 128
      and avatar.khetId.size() <= 80
  };

  public func outlinerFolderAllowed(folder : OutlinerFolder) : Bool {
    folder.folderId.size() > 0 and folder.folderId.size() <= 80
      and folder.name.size() > 0 and folder.name.size() <= 80
      and folder.parentId.size() <= 80
      and folder.parentId != folder.folderId
  };

  public func khetSceneMetaAllowed(meta : KhetSceneMeta) : Bool {
    meta.khetId.size() > 0 and meta.khetId.size() <= 80
      and meta.customLabel.size() <= 80
      and meta.folderId.size() <= 80
  };

  public func finiteFloat(value : Float) : Bool {
    value == value and value <= WORLD_COORD_LIMIT and value >= -WORLD_COORD_LIMIT
  };

  public func positionAllowed(pos : Position) : Bool {
    finiteFloat(pos.0) and finiteFloat(pos.1) and finiteFloat(pos.2)
  };

  public func rotationAllowed(rotation : Rotation) : Bool {
    finiteFloat(rotation.0) and finiteFloat(rotation.1) and finiteFloat(rotation.2)
  };

  public func scaleAllowed(scale : Scale) : Bool {
    finiteFloat(scale.0) and finiteFloat(scale.1) and finiteFloat(scale.2)
  };

  public func khetIdAllowed(khetId : Text) : Bool {
    khetId.size() > 0 and khetId.size() <= MAX_KHET_ID
  };

  func texturesAllowed(textures : ?[(Text, Blob)]) : Bool {
    switch (textures) {
      case null { true };
      case (?rows) {
        if (rows.size() > MAX_KHET_TEXTURES) { return false };
        for ((name, bytes) in rows.values()) {
          if (name.size() == 0 or name.size() > MAX_TEXTURE_NAME) { return false };
          if (bytes.size() > MAX_TEXTURE_BYTES) { return false };
        };
        true
      };
    }
  };

  func animationsAllowed(animations : ?[Text]) : Bool {
    switch (animations) {
      case null { true };
      case (?names) {
        if (names.size() > MAX_KHET_ANIMATIONS) { return false };
        for (name in names.values()) {
          if (name.size() == 0 or name.size() > MAX_KHET_ID) { return false };
        };
        true
      };
    }
  };

  /// Reject oversized or non-finite khet records before they enter stable storage.
  public func khetMetadataAllowed(khet : KhetMetadata) : Bool {
    khetIdAllowed(khet.khetId)
      and khet.khetType.size() > 0 and khet.khetType.size() <= MAX_KHET_TYPE
      and khet.hash.size() > 0 and khet.hash.size() <= MAX_KHET_HASH
      and positionAllowed(khet.position)
      and positionAllowed(khet.originalSize)
      and scaleAllowed(khet.scale)
      and (switch (khet.rotation) { case null { true }; case (?rotation) { rotationAllowed(rotation) } })
      and texturesAllowed(khet.textures)
      and animationsAllowed(khet.animations)
      and (switch (khet.code) { case null { true }; case (?code) { code.size() <= MAX_KHET_CODE } })
  };

  public func presenceWorldAllowed(world : PresenceWorld) : Bool {
    world.title.size() <= MAX_PRESENCE_TITLE
  };

};