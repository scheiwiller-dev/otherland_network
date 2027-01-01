/// Khet metadata and chunked blob storage for a UserNode world.
/// Chunks are stored as `(index, bytes)` rows; retries of an existing index skip the write.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Text "mo:core/Text";
import Blob "mo:core/Blob";
import Nat "mo:core/Nat";
import Array "mo:core/Array";
import Result "mo:core/Result";
import Types "../common/types";
import Access "../common/access";
import Presence "../common/presence";
import Runtime "runtime";
import Iter "mo:core/Iter";
import Option "mo:core/Option";

module {
  public func canReadWorld(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
  ) : Bool {
    Presence.canReadWorld(owner, rt.allowedReaders, rt.players, rt.bannedUsers, caller)
  };

  public func canBuild(owner : ?Principal, rt : Runtime.Runtime, caller : Principal) : Bool {
    Access.isWriter(owner, rt.allowedWriters, caller) or Access.isAdmin(owner, rt.moderators, caller)
  };

  public func initUpload(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
    canisterId : Principal,
    khetMetadata : Types.KhetMetadata,
  ) : Result.Result<Types.KhetUpload, Types.NodeError> {
    if (Option.isNull(owner)) { return #err(#notFound) };
    if (not canBuild(owner, rt, caller)) { return #err(#unauthorized) };
    if (not Types.khetMetadataAllowed(khetMetadata)) { return #err(#invalidInput) };
    if (khetMetadata.gltfDataSize > Presence.MAX_BLOB_BYTES) { return #err(#invalidInput) };
    if (rt.khets.size() >= Types.MAX_KHETS and rt.khets.get(Text.compare, khetMetadata.khetId) == null and rt.pendingKhets.get(Text.compare, khetMetadata.khetId) == null) {
      return #err(#limitReached);
    };
    let existing = rt.hashToBlobId.get(Text.compare, khetMetadata.hash);
    switch (existing) {
      case (?(blobId, true)) {
        let gltfDataRef = (canisterId, blobId, khetMetadata.gltfDataSize);
        rt.khets.add(Text.compare, khetMetadata.khetId, { khetMetadata with gltfDataRef = ?gltfDataRef });
        #ok(#existing(blobId))
      };
      case (_) {
        let newBlobId = khetMetadata.khetId;
        rt.hashToBlobId.add(Text.compare, khetMetadata.hash, (newBlobId, false));
        let gltfDataRef = (canisterId, newBlobId, khetMetadata.gltfDataSize);
        rt.pendingKhets.add(Text.compare, khetMetadata.khetId, { khetMetadata with gltfDataRef = ?gltfDataRef });
        #ok(#new(newBlobId))
      };
    }
  };

  public func storeChunkChecked(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
    blobId : Text,
    chunkIndex : Nat,
    chunkData : Blob,
  ) : Result.Result<(), Types.NodeError> {
    if (not Access.isWriter(owner, rt.allowedWriters, caller)) { return #err(#unauthorized) };
    if (not Presence.blobChunkAllowed(blobId, chunkIndex, chunkData.size())) { return #err(#invalidInput) };
    let existingChunks = rt.blobStore.get(Text.compare, blobId).get([]);
    if (not Presence.hasChunkIndex(existingChunks, chunkIndex) and existingChunks.size() >= Presence.MAX_BLOB_CHUNKS) {
      return #err(#limitReached);
    };
    storeChunk(rt, blobId, chunkIndex, chunkData);
    #ok(())
  };

  public func khetIsPrivate(rt : Runtime.Runtime, khetId : Text) : Bool {
    switch (rt.khetPermissions.get(Text.compare, khetId)) {
      case (?(readers, _)) { readers.size() > 0 };
      case null { false };
    }
  };

  public func khetVisibleTo(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
    khetId : Text,
    includePrivate : Bool,
  ) : Bool {
    if (includePrivate) { return true };
    if (not khetIsPrivate(rt, khetId)) { return true };
    if (Access.isOwner(owner, caller) or canBuild(owner, rt, caller)) { return true };
    switch (rt.khetPermissions.get(Text.compare, khetId)) {
      case (?(readers, _)) {
        Option.isSome(readers.find<Principal>(func(p) { p == caller }))
      };
      case null { true };
    }
  };

  public func commitBlob(rt : Runtime.Runtime, blobId : Text, totalSize : Nat, totalChunks : Nat) : ?Text {
    if (not Presence.blobChunkAllowed(blobId, 0, 1) and Text.size(blobId) == 0) {
      return ?"Invalid blob id";
    };
    if (Text.size(blobId) == 0 or Text.size(blobId) > Presence.MAX_BLOB_ID) {
      return ?"Invalid blob id";
    };
    if (totalChunks == 0 or totalChunks > Presence.MAX_BLOB_CHUNKS) {
      return ?"Invalid chunk count";
    };
    if (totalSize == 0 or totalSize > Presence.MAX_BLOB_BYTES) {
      return ?"Invalid blob size";
    };
    switch (rt.blobStore.get(Text.compare, blobId)) {
      case null { ?("No chunks found for blobId: " # blobId) };
      case (?chunks) {
        if (chunks.size() != totalChunks) {
          return ?("Missing chunks for blobId: " # blobId # ". Expected " # totalChunks.toText() # ", got " # chunks.size().toText());
        };
        var actualSize : Nat = 0;
        var seen = 0;
        // Require a dense 0..n-1 index set so a missing middle chunk cannot finalize.
        let ordered = chunks.sort(func(a, b) { Nat.compare(a.0, b.0) });
        for ((index, chunk) in ordered.values()) {
          if (index != seen) {
            return ?("Missing chunks for blobId: " # blobId # ". Expected " # totalChunks.toText() # ", got " # chunks.size().toText());
          };
          actualSize += chunk.size();
          seen += 1;
        };
        if (actualSize != totalSize) {
          return ?("Size mismatch for blobId: " # blobId # ". Expected " # totalSize.toText() # ", got " # actualSize.toText());
        };
        rt.blobMetaStore.add(Text.compare, blobId, totalSize);
        null
      };
    }
  };

  public func finalizeUpload(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
    khetId : Text,
    blobId : Text,
    totalChunks : Nat,
  ) : ?Text {
    if (not canBuild(owner, rt, caller)) { return ?"Unauthorized" };
    switch (rt.pendingKhets.get(Text.compare, khetId)) {
      case null { ?"Khet not found in pending store" };
      case (?khet) {
        switch (khet.gltfDataRef) {
          case null { ?"gltfDataRef is unexpectedly null" };
          case (?ref) {
            if (ref.1 != blobId) { return ?"Blob id does not match pending khet" };
            switch (commitBlob(rt, blobId, ref.2, totalChunks)) {
              case (?error) { ?error };
              case null {
                rt.khets.add(Text.compare, khet.khetId, khet);
                rt.pendingKhets.remove(Text.compare, khet.khetId);
                switch (rt.hashToBlobId.get(Text.compare, khet.hash)) {
                  case (?(existingBlobId, _)) {
                    rt.hashToBlobId.add(Text.compare, khet.hash, (existingBlobId, true));
                  };
                  case null {};
                };
                null
              };
            }
          };
        }
      };
    }
  };

  public func storeChunk(rt : Runtime.Runtime, blobId : Text, chunkIndex : Nat, chunkData : Blob) {
    let existingChunks = rt.blobStore.get(Text.compare, blobId).get([]);
    if (Presence.hasChunkIndex(existingChunks, chunkIndex)) {
      return;
    };
    if (existingChunks.size() >= Presence.MAX_BLOB_CHUNKS) {
      return;
    };
    let newChunks = Array.tabulate(existingChunks.size() + 1, func(i) : (Nat, Blob) = if (i < existingChunks.size()) existingChunks[i] else (chunkIndex, chunkData));
    rt.blobStore.add(Text.compare, blobId, newChunks);
  };

  public func getChunk(rt : Runtime.Runtime, blobId : Text, chunkIndex : Nat) : ?Blob {
    switch (rt.blobStore.get(Text.compare, blobId)) {
      case null { null };
      case (?chunks) {
        switch (chunks.find<(Nat, Blob)>(func(chunk) { chunk.0 == chunkIndex })) {
          case null { null };
          case (?(_, chunkData)) { ?chunkData };
        }
      };
    }
  };

  public func storageUsage(rt : Runtime.Runtime) : Nat {
    var total : Nat = 0;
    for ((_, size) in rt.blobMetaStore.entries()) {
      total += size;
    };
    if (total > 0) { return total };
    for ((_, chunks) in rt.blobStore.entries()) {
      for ((_, chunk) in chunks.values()) {
        total += chunk.size();
      };
    };
    total
  };

  public func blobStillReferenced(rt : Runtime.Runtime, blobId : Text) : Bool {
    for ((_, khet) in rt.khets.entries()) {
      switch (khet.gltfDataRef) {
        case (?( _, refId, _)) { if (refId == blobId) { return true } };
        case null {};
      };
    };
    for ((_, khet) in rt.pendingKhets.entries()) {
      switch (khet.gltfDataRef) {
        case (?( _, refId, _)) { if (refId == blobId) { return true } };
        case null {};
      };
    };
    false
  };

  public func dropUnreferencedBlob(rt : Runtime.Runtime, blobId : Text) {
    if (blobStillReferenced(rt, blobId)) { return };
    rt.blobStore.remove(Text.compare, blobId);
    rt.blobMetaStore.remove(Text.compare, blobId);
    var dropHash : ?Text = null;
    for ((hash, (storedId, _)) in rt.hashToBlobId.entries()) {
      if (storedId == blobId) { dropHash := ?hash };
    };
    switch (dropHash) {
      case (?hash) { rt.hashToBlobId.remove(Text.compare, hash) };
      case null {};
    };
  };

  public func updateMetadata(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
    khetId : Text,
    newMetadata : Types.KhetMetadata,
  ) : Result.Result<(), Text> {
    switch (rt.khets.get(Text.compare, khetId)) {
      case (?existing) {
        let khetWriters = switch (rt.khetPermissions.get(Text.compare, khetId)) {
          case (?(_, writers)) { ?writers };
          case null { null };
        };
        if (not Access.canWriteKhet(owner, rt.allowedWriters, khetWriters, caller)) {
          return #err("Unauthorized");
        };
        if (newMetadata.khetId != khetId or not Types.khetMetadataAllowed(newMetadata)) {
          return #err("Invalid khet metadata");
        };
        rt.khets.add(Text.compare, khetId, {
          newMetadata with
          hash = existing.hash;
          gltfDataRef = existing.gltfDataRef;
          gltfDataSize = existing.gltfDataSize;
        });
        #ok(())
      };
      case null { #err("Khet not found") };
    }
  };
};
