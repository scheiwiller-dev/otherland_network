// Pure helpers for Administrator social, invite, access, and audit-log rules.
// Kept free of actor state so Motoko tests can cover the new endpoints' logic.

import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Array "mo:core/Array";
import Types "types";

module {
  public let MAX_ACTIVE_INVITES : Nat = 10;
  public let MAX_ACCESS_REQUESTS_PER_OWNER : Nat = 50;
  public let MAX_OUTGOING_ACCESS_REQUESTS : Nat = 20;
  public let MAX_AUDIT_LOG : Nat = 50;
  public let MAX_AUDIT_PAGE : Nat = 50;
  public let MAX_FRIEND_REQUESTS_PER_USER : Nat = 50;
  public let MAX_ALLOW_BATCH : Nat = 50;
  public let INVITE_TTL_NS : Int = 604_800_000_000_000; // 7 days in nanoseconds

  public func normalizeUsername(name : Text) : Text {
    name.toLower()
  };

  public func usernamesMatch(a : Text, b : Text) : Bool {
    normalizeUsername(a) == normalizeUsername(b)
  };

  public func accessModeFromPublic(isPublic : Bool) : Types.NodeAccessMode {
    if (isPublic) { #public_ } else { #allowlist }
  };

  public func isPublicMode(mode : Types.NodeAccessMode) : Bool {
    switch (mode) {
      case (#public_) { true };
      case (_) { false };
    }
  };

  public func accessModeLabel(mode : Types.NodeAccessMode) : Text {
    switch (mode) {
      case (#public_) { "public" };
      case (#friends) { "friends" };
      case (#allowlist) { "allowlist" };
    }
  };

  public func clampAuditLimit(limit : Nat) : Nat {
    if (limit == 0 or limit > MAX_AUDIT_PAGE) { MAX_AUDIT_PAGE } else { limit }
  };

  // Newest entries first. `offset` skips that many newest rows.
  public func pageAuditLog(
    entries : [Types.AuditLogEntry],
    offset : Nat,
    limit : Nat,
  ) : [Types.AuditLogEntry] {
    let size = entries.size();
    if (offset >= size) { return [] };
    let pageLimit = clampAuditLimit(limit);
    let available = Nat.sub(size, offset);
    let take = if (pageLimit < available) { pageLimit } else { available };
    Array.tabulate<Types.AuditLogEntry>(take, func(i : Nat) : Types.AuditLogEntry {
      let index = Nat.sub(Nat.sub(size, 1), Nat.add(offset, i));
      entries[index]
    })
  };

  public func looksLikeLegacyInviteToken(token : Text) : Bool {
    // Old tokens were `counter-timestamp`. New tokens are hex.
    token.contains(#text "-")
  };

  public func pruneExpiredInvites(
    entries : [(Text, Types.Invitation)],
    now : Int,
  ) : [(Text, Types.Invitation)] {
    entries.filter(func((_, invitation)) { invitation.expiration >= now })
  };
};
