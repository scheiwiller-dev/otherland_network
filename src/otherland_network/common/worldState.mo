/// Compact persistent interaction-state helpers for UserNode.
/// Rate limiting uses a per-caller token bucket (capacity 4, refill 1/s) so
/// live interaction writes cannot burn unbounded update cycles.
/// Kept free of actor state so Motoko tests can cover query, role, rate, and cap logic.

import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Float "mo:core/Float";
import Array "mo:core/Array";
import Text "mo:core/Text";
import Result "mo:core/Result";
import Types "types";
import Compare "compare";
import Access "access";
import Presence "presence";

module {
  public let MAX_WORLD_STATE_ENTRIES : Nat = 256;
  public let MAX_WORLD_STATE_BATCH : Nat = 32;
  public let MAX_CUSTOM_VARS : Nat = 16;
  public let MAX_CUSTOM_VAR_KEY : Nat = 40;
  public let MAX_CUSTOM_VAR_VALUE : Nat = 120;
  public let MAX_KHET_ID : Nat = 80;
  public let MAX_EMISSIVE_COLOR : Nat = 16;
  public let MAX_LUMINOSITY : Float = 5.0;
  public let RATE_BUCKET_CAPACITY : Nat = 4;
  public let RATE_REFILL_NS : Int = 1_000_000_000; // one token per second

  public type RateBucket = {
    tokens : Nat;
    updatedAt : Int;
  };

  public func defaultRateBucket(now : Int) : RateBucket {
    { tokens = RATE_BUCKET_CAPACITY; updatedAt = now }
  };

  public func customVarAllowed(pair : (Text, Text)) : Bool {
    let (key, value) = pair;
    key.size() > 0 and key.size() <= MAX_CUSTOM_VAR_KEY and value.size() <= MAX_CUSTOM_VAR_VALUE
  };

  public func customVarsAllowed(vars : [(Text, Text)]) : Bool {
    if (vars.size() > MAX_CUSTOM_VARS) { return false };
    for (pair in vars.values()) {
      if (not customVarAllowed(pair)) { return false };
    };
    true
  };

  public func luminosityAllowed(value : ?Float) : Bool {
    switch (value) {
      case null { true };
      case (?amount) {
        amount == amount and amount >= 0.0 and amount <= MAX_LUMINOSITY
      };
    }
  };

  public func emissiveColorAllowed(value : ?Text) : Bool {
    switch (value) {
      case null { true };
      case (?color) { color.size() > 0 and color.size() <= MAX_EMISSIVE_COLOR };
    }
  };

  public func entryAllowed(entry : Types.WorldStateEntry) : Bool {
    entry.khetId.size() > 0 and entry.khetId.size() <= MAX_KHET_ID
      and luminosityAllowed(entry.luminosity)
      and emissiveColorAllowed(entry.emissiveColor)
      and customVarsAllowed(entry.customVars)
  };

  public func batchAllowed(entries : [Types.WorldStateEntry]) : Bool {
    if (entries.size() == 0 or entries.size() > MAX_WORLD_STATE_BATCH) { return false };
    for (entry in entries.values()) {
      if (not entryAllowed(entry)) { return false };
    };
    true
  };

  public func canUpdatePersistentState(
    owner : ?Principal,
    allowedReaders : Map.Map<Principal, ()>,
    players : Map.Map<Principal, Types.PlayerData>,
    banned : Map.Map<Principal, ()>,
    guests : Map.Map<Principal, ()>,
    caller : Principal,
  ) : Bool {
    if (Presence.isBanned(banned, caller)) { return false };
    if (Access.isGuest(guests, caller)) { return false };
    Presence.canReadWorld(owner, allowedReaders, players, banned, caller)
  };

  public func canResetWorldState(
    owner : ?Principal,
    allowedWriters : Map.Map<Principal, ()>,
    admins : Map.Map<Principal, ()>,
    caller : Principal,
  ) : Bool {
    Access.isWriter(owner, allowedWriters, caller) or Access.isAdmin(owner, admins, caller)
  };

  public func refillBucket(bucket : RateBucket, now : Int) : RateBucket {
    if (now <= bucket.updatedAt) { return bucket };
    let elapsed = now - bucket.updatedAt;
    let gained = (elapsed / RATE_REFILL_NS).toNat();
    if (gained == 0) { return bucket };
    let nextTokens = Nat.min(RATE_BUCKET_CAPACITY, bucket.tokens + gained);
    {
      tokens = nextTokens;
      updatedAt = bucket.updatedAt + gained.toInt() * RATE_REFILL_NS;
    }
  };

  public func consumeRateToken(bucket : RateBucket, now : Int) : ?RateBucket {
    let filled = refillBucket(bucket, now);
    if (filled.tokens == 0) { return null };
    ?{ tokens = filled.tokens - 1; updatedAt = filled.updatedAt }
  };

  func replaceEntry(entries : [Types.WorldStateEntry], next : Types.WorldStateEntry) : [Types.WorldStateEntry] {
    var found = false;
    let mapped = Array.tabulate<Types.WorldStateEntry>(entries.size(), func(i) {
      if (entries[i].khetId == next.khetId) {
        found := true;
        next
      } else {
        entries[i]
      }
    });
    if (found) {
      mapped
    } else {
      Array.tabulate<Types.WorldStateEntry>(entries.size() + 1, func(i) {
        if (i < entries.size()) { entries[i] } else { next }
      })
    }
  };

  public func stampEntry(entry : Types.WorldStateEntry, now : Int) : Types.WorldStateEntry {
    {
      entry with
      updatedAt = if (entry.updatedAt > 0) { entry.updatedAt } else { now };
    }
  };

  public func mergeBatch(
    existing : [Types.WorldStateEntry],
    incoming : [Types.WorldStateEntry],
    now : Int,
  ) : Result.Result<[Types.WorldStateEntry], Text> {
    if (not batchAllowed(incoming)) { return #err("Invalid world state") };
    var next = existing;
    for (entry in incoming.values()) {
      next := replaceEntry(next, stampEntry(entry, now));
    };
    if (next.size() > MAX_WORLD_STATE_ENTRIES) { return #err("Too many world state entries") };
    #ok(next)
  };

  public func removeKhet(entries : [Types.WorldStateEntry], khetId : Text) : [Types.WorldStateEntry] {
    entries.filter(func(entry) { entry.khetId != khetId })
  };

  public func findEntry(entries : [Types.WorldStateEntry], khetId : Text) : ?Types.WorldStateEntry {
    entries.find<Types.WorldStateEntry>(func(entry) { entry.khetId == khetId })
  };
}
