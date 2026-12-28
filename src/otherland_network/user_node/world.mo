/// Persistent world-state writes for UserNode.
/// Updates consume a per-caller token so interaction spam cannot dominate cycles.
import Principal "mo:core/Principal";
import Time "mo:core/Time";
import Result "mo:core/Result";
import Types "../common/types";
import WorldState "../common/worldState";
import Compare "../common/compare";
import Runtime "runtime";
import Map "mo:core/Map";

module {
  public func canInteractPersist(owner : ?Principal, rt : Runtime.Runtime, caller : Principal) : Bool {
    WorldState.canUpdatePersistentState(owner, rt.allowedReaders, rt.players, rt.bannedUsers, rt.guests, caller)
  };

  public func applyBatch(
    owner : ?Principal,
    rt : Runtime.Runtime,
    caller : Principal,
    store : [Types.WorldStateEntry],
    entries : [Types.WorldStateEntry],
  ) : Result.Result<[Types.WorldStateEntry], Text> {
    if (not canInteractPersist(owner, rt, caller)) { return #err("Unauthorized") };
    let now = Time.now();
    let current = switch (rt.worldStateRate.get(Compare.principalCompare, caller)) {
      case (?bucket) { bucket };
      case null { WorldState.defaultRateBucket(now) };
    };
    switch (WorldState.consumeRateToken(current, now)) {
      case null { #err("Rate limited") };
      case (?nextBucket) {
        rt.worldStateRate.add(Compare.principalCompare, caller, nextBucket);
        WorldState.mergeBatch(store, entries, now)
      };
    }
  };
};
