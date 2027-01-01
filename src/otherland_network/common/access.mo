/// Pure owner / reader / writer / admin checks used by UserNode and its tests.
/// These helpers never trap: missing owner or ACL rows simply deny access.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Array "mo:core/Array";
import Compare "compare";

module {
  public func isOwner(owner : ?Principal, caller : Principal) : Bool {
    switch (owner) {
      case (?own) { caller == own };
      case null { false };
    }
  };

  public func isReader(
    owner : ?Principal,
    allowedReaders : Map.Map<Principal, ()>,
    caller : Principal
  ) : Bool {
    if (isOwner(owner, caller)) { return true };
    Option.isSome(allowedReaders.get(Compare.principalCompare, caller))
  };

  public func isWriter(
    owner : ?Principal,
    allowedWriters : Map.Map<Principal, ()>,
    caller : Principal
  ) : Bool {
    if (isOwner(owner, caller)) { return true };
    Option.isSome(allowedWriters.get(Compare.principalCompare, caller))
  };

  public func isModerator(
    owner : ?Principal,
    moderators : Map.Map<Principal, ()>,
    caller : Principal
  ) : Bool {
    isAdmin(owner, moderators, caller)
  };

  public func isAdmin(
    owner : ?Principal,
    admins : Map.Map<Principal, ()>,
    caller : Principal
  ) : Bool {
    if (isOwner(owner, caller)) { return true };
    Option.isSome(admins.get(Compare.principalCompare, caller))
  };

  public func isGuest(
    guests : Map.Map<Principal, ()>,
    caller : Principal
  ) : Bool {
    Option.isSome(guests.get(Compare.principalCompare, caller))
  };

  public func canWriteKhet(
    owner : ?Principal,
    allowedWriters : Map.Map<Principal, ()>,
    khetWriters : ?[Principal],
    caller : Principal
  ) : Bool {
    if (isOwner(owner, caller)) { return true };
    if (isWriter(owner, allowedWriters, caller)) { return true };
    switch (khetWriters) {
      case (?list) {
        Option.isSome(list.find<Principal>(func(p) { p == caller }))
      };
      case null { false };
    }
  };
}
