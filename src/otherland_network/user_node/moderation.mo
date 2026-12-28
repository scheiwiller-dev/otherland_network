/// UserNode access lists, 5-tier role mirrors, bans, mutes, and guest flags.
/// Administrator is the source of truth for roles; this canister enforces them locally.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Option "mo:core/Option";
import Result "mo:core/Result";
import Access "../common/access";
import Presence "../common/presence";
import Identity "../common/identity";
import Compare "../common/compare";
import Types "../common/types";
import Runtime "runtime";

module {
  public func canModerate(owner : ?Principal, rt : Runtime.Runtime, caller : Principal) : Bool {
    Access.isAdmin(owner, rt.moderators, caller)
  };

  public func grantRead(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) {
    switch (owner) {
      case (?own) { if (caller == own) { rt.allowedReaders.add(Compare.principalCompare, user, ()) } };
      case null {};
    };
  };

  public func revokeRead(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) {
    switch (owner) {
      case (?own) { if (caller == own) { rt.allowedReaders.remove(Compare.principalCompare, user) } };
      case null {};
    };
  };

  public func grantWrite(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) {
    switch (owner) {
      case (?own) {
        if (caller == own or caller == administratorId) {
          rt.allowedWriters.add(Compare.principalCompare, user, ());
          rt.allowedReaders.add(Compare.principalCompare, user, ());
        };
      };
      case null {};
    };
  };

  public func revokeWrite(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) {
    switch (owner) {
      case (?own) {
        if ((caller == own or caller == administratorId) and user != own) {
          rt.allowedWriters.remove(Compare.principalCompare, user);
        };
      };
      case null {};
    };
  };

  public func setModerator(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, user : Principal, enabled : Bool) {
    switch (owner) {
      case (?own) {
        if (caller != own and caller != administratorId) { return };
        if (user == own) { return };
        if (enabled) {
          if (rt.moderators.size() >= Presence.MAX_ADMINS and Option.isNull(rt.moderators.get(Compare.principalCompare, user))) {
            return;
          };
          rt.moderators.add(Compare.principalCompare, user, ());
          rt.allowedWriters.add(Compare.principalCompare, user, ());
          rt.guests.remove(Compare.principalCompare, user);
        } else {
          rt.moderators.remove(Compare.principalCompare, user);
        };
      };
      case null {};
    };
  };

  public func setGuest(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, user : Principal, enabled : Bool) {
    switch (owner) {
      case (?own) {
        if (caller != own and caller != administratorId) { return };
        if (user == own) { return };
        if (enabled) {
          if (rt.guests.size() >= Presence.MAX_GUESTS and Option.isNull(rt.guests.get(Compare.principalCompare, user))) {
            return;
          };
          rt.guests.add(Compare.principalCompare, user, ());
          rt.allowedWriters.remove(Compare.principalCompare, user);
          rt.moderators.remove(Compare.principalCompare, user);
        } else {
          rt.guests.remove(Compare.principalCompare, user);
        };
      };
      case null {};
    };
  };

  public func addReader(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, reader : Principal) : Result.Result<(), Types.NodeError> {
    switch (owner) {
      case (?own) {
        if (caller == own or caller == administratorId) {
          rt.allowedReaders.add(Compare.principalCompare, reader, ());
          #ok(())
        } else {
          #err(#unauthorized)
        };
      };
      case null { #err(#notFound) };
    };
  };

  public func addReaders(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, readers : [Principal]) : Result.Result<(), Types.NodeError> {
    switch (owner) {
      case (?own) {
        if (caller != own and caller != administratorId) { return #err(#unauthorized) };
        if (readers.size() > 50) { return #err(#limitReached) };
        for (reader in readers.values()) {
          rt.allowedReaders.add(Compare.principalCompare, reader, ());
        };
        #ok(())
      };
      case null { #err(#notFound) };
    };
  };

  public func removeReader(owner : ?Principal, administratorId : Principal, rt : Runtime.Runtime, caller : Principal, reader : Principal) : Result.Result<(), Types.NodeError> {
    if (Option.isNull(owner)) { return #err(#notFound) };
    if (not Identity.canManageReaders(owner, administratorId, caller)) {
      return #err(#unauthorized);
    };
    rt.allowedReaders.remove(Compare.principalCompare, reader);
    #ok(())
  };

  public func kickUser(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) : Result.Result<(), Text> {
    if (not canModerate(owner, rt, caller)) { return #err("Unauthorized") };
    switch (owner) {
      case (?own) { if (user == own) { return #err("Cannot kick the node owner") } };
      case null { return #err("Owner not set") };
    };
    rt.players.remove(Compare.principalCompare, user);
    #ok(())
  };

  public func banUser(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) : Result.Result<(), Text> {
    if (not canModerate(owner, rt, caller)) { return #err("Unauthorized") };
    switch (owner) {
      case (?own) { if (user == own) { return #err("Cannot ban the node owner") } };
      case null { return #err("Owner not set") };
    };
    if (rt.bannedUsers.size() >= Presence.MAX_BANNED_USERS and Option.isNull(rt.bannedUsers.get(Compare.principalCompare, user))) {
      return #err("Ban list is full");
    };
    rt.bannedUsers.add(Compare.principalCompare, user, ());
    rt.players.remove(Compare.principalCompare, user);
    #ok(())
  };

  public func unbanUser(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) : Result.Result<(), Text> {
    if (not canModerate(owner, rt, caller)) { return #err("Unauthorized") };
    rt.bannedUsers.remove(Compare.principalCompare, user);
    #ok(())
  };

  public func muteUser(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) : Result.Result<(), Text> {
    if (not canModerate(owner, rt, caller)) { return #err("Unauthorized") };
    switch (owner) {
      case (?own) { if (user == own) { return #err("Cannot mute the node owner") } };
      case null { return #err("Owner not set") };
    };
    if (rt.mutedUsers.size() >= Presence.MAX_MUTED_USERS and Option.isNull(rt.mutedUsers.get(Compare.principalCompare, user))) {
      return #err("Mute list is full");
    };
    rt.mutedUsers.add(Compare.principalCompare, user, ());
    #ok(())
  };

  public func unmuteUser(owner : ?Principal, rt : Runtime.Runtime, caller : Principal, user : Principal) : Result.Result<(), Text> {
    if (not canModerate(owner, rt, caller)) { return #err("Unauthorized") };
    rt.mutedUsers.remove(Compare.principalCompare, user);
    #ok(())
  };
};
