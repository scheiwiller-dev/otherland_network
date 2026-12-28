/// In-memory UserNode maps reconstructed from the actor's stable arrays.
/// Blob chunks stay in stable arrays across upgrades; postupgrade rebuilds the maps.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Text "mo:core/Text";
import Blob "mo:core/Blob";
import Nat "mo:core/Nat";
import Iter "mo:core/Iter";
import Types "../common/types";
import Compare "../common/compare";
import WorldState "../common/worldState";

module {
  public type Runtime = {
    var allowedReaders : Map.Map<Principal, ()>;
    var allowedWriters : Map.Map<Principal, ()>;
    var khets : Map.Map<Text, Types.KhetMetadata>;
    var khetPermissions : Map.Map<Text, ([Principal], [Principal])>;
    var pendingKhets : Map.Map<Text, Types.KhetMetadata>;
    var hashToBlobId : Map.Map<Text, (Text, Bool)>;
    var blobStore : Map.Map<Text, [(Nat, Blob)]>;
    var blobMetaStore : Map.Map<Text, Nat>;
    var players : Map.Map<Principal, Types.PlayerData>;
    var bannedUsers : Map.Map<Principal, ()>;
    var mutedUsers : Map.Map<Principal, ()>;
    var moderators : Map.Map<Principal, ()>;
    var guests : Map.Map<Principal, ()>;
    var worldStateRate : Map.Map<Principal, WorldState.RateBucket>;
  };

  public type StableSnapshot = {
    allowedReadersEntries : [(Principal, ())];
    allowedWritersEntries : [(Principal, ())];
    khetStore : [(Text, Types.KhetMetadata)];
    pendingKhetStore : [(Text, Types.KhetMetadata)];
    hashToBlobIdStore : [(Text, (Text, Bool))];
    blobStoreStable : [(Text, [(Nat, Blob)])];
    blobMetaStoreStable : [(Text, Nat)];
    khetPermissionsEntries : [(Text, ([Principal], [Principal]))];
    playerStore : [(Principal, Types.PlayerData)];
    bannedUsersEntries : [(Principal, ())];
    mutedUsersEntries : [(Principal, ())];
    moderatorEntries : [(Principal, ())];
    guestEntries : [(Principal, ())];
  };

  public func restore(
    allowedReadersEntries : [(Principal, ())],
    allowedWritersEntries : [(Principal, ())],
    khetStore : [(Text, Types.KhetMetadata)],
    pendingKhetStore : [(Text, Types.KhetMetadata)],
    hashToBlobIdStore : [(Text, (Text, Bool))],
    blobStoreStable : [(Text, [(Nat, Blob)])],
    blobMetaStoreStable : [(Text, Nat)],
    khetPermissionsEntries : [(Text, ([Principal], [Principal]))],
    playerStore : [(Principal, Types.PlayerData)],
    bannedUsersEntries : [(Principal, ())],
    mutedUsersEntries : [(Principal, ())],
    moderatorEntries : [(Principal, ())],
    guestEntries : [(Principal, ())],
  ) : Runtime {
    {
      var allowedReaders = Map.fromIter<Principal, ()>(allowedReadersEntries.values(), Compare.principalCompare);
      var allowedWriters = Map.fromIter<Principal, ()>(allowedWritersEntries.values(), Compare.principalCompare);
      var khets = Map.fromIter<Text, Types.KhetMetadata>(khetStore.values(), Text.compare);
      var khetPermissions = Map.fromIter<Text, ([Principal], [Principal])>(khetPermissionsEntries.values(), Text.compare);
      var pendingKhets = Map.fromIter<Text, Types.KhetMetadata>(pendingKhetStore.values(), Text.compare);
      var hashToBlobId = Map.fromIter<Text, (Text, Bool)>(hashToBlobIdStore.values(), Text.compare);
      var blobStore = Map.fromIter<Text, [(Nat, Blob)]>(blobStoreStable.values(), Text.compare);
      var blobMetaStore = Map.fromIter<Text, Nat>(blobMetaStoreStable.values(), Text.compare);
      var players = Map.fromIter<Principal, Types.PlayerData>(playerStore.values(), Compare.principalCompare);
      var bannedUsers = Map.fromIter<Principal, ()>(bannedUsersEntries.values(), Compare.principalCompare);
      var mutedUsers = Map.fromIter<Principal, ()>(mutedUsersEntries.values(), Compare.principalCompare);
      var moderators = Map.fromIter<Principal, ()>(moderatorEntries.values(), Compare.principalCompare);
      var guests = Map.fromIter<Principal, ()>(guestEntries.values(), Compare.principalCompare);
      var worldStateRate = Map.empty<Principal, WorldState.RateBucket>();
    }
  };

  public func empty() : Runtime {
    restore([], [], [], [], [], [], [], [], [], [], [], [], [])
  };

  public func snapshot(rt : Runtime) : StableSnapshot {
    {
      allowedReadersEntries = rt.allowedReaders.entries().toArray();
      allowedWritersEntries = rt.allowedWriters.entries().toArray();
      khetStore = rt.khets.entries().toArray();
      pendingKhetStore = rt.pendingKhets.entries().toArray();
      hashToBlobIdStore = rt.hashToBlobId.entries().toArray();
      blobStoreStable = rt.blobStore.entries().toArray();
      blobMetaStoreStable = rt.blobMetaStore.entries().toArray();
      khetPermissionsEntries = rt.khetPermissions.entries().toArray();
      playerStore = rt.players.entries().toArray();
      bannedUsersEntries = rt.bannedUsers.entries().toArray();
      mutedUsersEntries = rt.mutedUsers.entries().toArray();
      moderatorEntries = rt.moderators.entries().toArray();
      guestEntries = rt.guests.entries().toArray();
    }
  };
};
