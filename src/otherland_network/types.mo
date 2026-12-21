// types.mo - Shared types for Otherland Network
// Import this in both cardinal.mo and user_node.mo to avoid duplication

import Principal "mo:core/Principal";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Float "mo:core/Float";

module {

  public type Position = (Float, Float, Float);
  public type Size     = (Float, Float, Float);
  public type Scale    = (Float, Float, Float);
  public type Rotation = (Float, Float, Float); // Euler radians (rx, ry, rz)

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

  public type NodeRole = {
    #visitor;
    #builder;
    #moderator;
  };

  public type PresenceStatus = {
    #online;
    #away;
    #offline;
  };

  public type FriendPresence = {
    friend   : Principal;
    lastSeen : Int;
    status   : PresenceStatus;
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
    cycles     : ?Nat; // Only provided if caller is the owner
    title      : ?Text; // Owner-chosen name, null when unset
  };

};