/// User-node provisioning, WASM registry, cycle top-ups, and node upgrades.
/// Creating a node spends Administrator cycles and is refused below 2.5T.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Cycles "mo:core/Cycles";
import Blob "mo:core/Blob";
import Array "mo:core/Array";
import Nat "mo:core/Nat";
import Result "mo:core/Result";
import Debug "mo:core/Debug";
import Text "mo:core/Text";
import Nat8 "mo:core/Nat8";
import Nat64 "mo:core/Nat64";
import Types "../common/types";
import IcManagement "../common/ic_management";
import Social "../common/social";
import Compare "../common/compare";
import Runtime "runtime";
import Registry "registry";

module {
  public let MIN_PROVISION_BALANCE : Nat = 2_500_000_000_000;
  public let CREATE_CANISTER_CYCLES : Nat = 1_200_000_000_000;
  public let INSTALL_CYCLES : Nat = 100_000_000;
  public let INIT_CYCLES : Nat = 100_000_000;
  public let MAX_AUTO_UPGRADE_BATCH : Nat = 25;

  public func beginProvision(rt : Runtime.Runtime, caller : Principal) : Bool {
    if (rt.provisioning.get(Compare.principalCompare, caller) != null) { return false };
    rt.provisioning.add(Compare.principalCompare, caller, ());
    true
  };

  public func endProvision(rt : Runtime.Runtime, caller : Principal) {
    rt.provisioning.remove(Compare.principalCompare, caller);
  };

  public func storeWasm(wasmModuleBlob : Blob) : Result.Result<(), Text> {
    if (not Social.wasmModuleAllowed(wasmModuleBlob.size())) {
      if (wasmModuleBlob.size() == 0) { return #err("Empty WASM module") };
      return #err("WASM module is too large");
    };
    #ok(())
  };

  /// Compact fingerprint so auto-upgrade batches can skip nodes already on this Wasm.
  public func wasmFingerprint(wasmModuleBlob : Blob) : Text {
    var hash : Nat64 = 14695981039346656037;
    for (byte in wasmModuleBlob.values()) {
      hash := (hash ^ byte.toNat().toNat64()) *% 1099511628211;
    };
    wasmModuleBlob.size().toText() # ":" # hash.toText()
  };

  public func nodeErrorOk(result : Result.Result<(), Types.NodeError>) : Bool {
    switch (result) {
      case (#ok(())) { true };
      case (#err(_)) { false };
    }
  };

  public func publicSyncMessage() : Text { "Could not sync node visibility" };

  public func registerNewNode(rt : Runtime.Runtime, caller : Principal, canisterId : Principal) {
    rt.registry.add(Compare.principalCompare, caller, canisterId);
    Registry.setAccessMode(rt, caller, #allowlist);
    let allowedMap = Map.empty<Principal, ()>();
    allowedMap.add(Compare.principalCompare, caller, ());
    rt.accessControl.add(Compare.principalCompare, caller, allowedMap);
  };

  public func installAndInit(
    wasmModuleBlob : Blob,
    canisterId : Principal,
    owner : Principal,
  ) : async Result.Result<(), Text> {
    let ic = IcManagement.management();
    await (with cycles = INSTALL_CYCLES) ic.install_code({
      canister_id = canisterId;
      wasm_module = wasmModuleBlob;
      arg = Array.toBlob([]);
      mode = #install;
    });
    Debug.print("install_code done - balance now: " # Cycles.balance().toText());
    let userCanister = actor(canisterId.toText()) : actor {
      init : (Principal) -> async ();
    };
    await (with cycles = INIT_CYCLES) userCanister.init(owner);
    Debug.print("init done - balance now: " # Cycles.balance().toText());
    #ok(())
  };

  public func upgradeNode(canisterId : Principal, wasmModuleBlob : Blob) : async () {
    let ic = IcManagement.management();
    await ic.install_code({
      canister_id = canisterId;
      wasm_module = wasmModuleBlob;
      arg = Array.toBlob([]);
      mode = #upgrade(?{
        skip_pre_upgrade = null;
        wasm_memory_persistence = ?#keep;
      });
    });
  };

  public func tryUpgradeNode(canisterId : Principal, wasmModuleBlob : Blob) : async Result.Result<(), Text> {
    try {
      await upgradeNode(canisterId, wasmModuleBlob);
      #ok(())
    } catch (_err) {
      #err("Upgrade failed")
    }
  };

  public func syncNodePublic(canisterId : Principal, isPublic : Bool) : async Result.Result<(), Text> {
    let userNodeActor = actor(canisterId.toText()) : actor {
      setNodePublic : (Bool) -> async Result.Result<(), Types.NodeError>;
    };
    try {
      switch (await userNodeActor.setNodePublic(isPublic)) {
        case (#ok(())) { #ok(()) };
        case (#err(_)) { #err(publicSyncMessage()) };
      }
    } catch (_) {
      #err(publicSyncMessage())
    }
  };

  public func topUpNode(canisterId : Principal, amount : Nat) : async () {
    await (with cycles = amount) (actor(canisterId.toText()) : actor { acceptCycles : () -> async () }).acceptCycles();
  };

  public func nodeCycles(canisterId : Principal) : async Nat {
    let nodeActor = actor(canisterId.toText()) : actor { getCyclesBalance : () -> async Nat };
    try { await nodeActor.getCyclesBalance() } catch (_) { 0 }
  };
};
