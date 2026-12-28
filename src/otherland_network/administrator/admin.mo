/// Administrator claim, controller audit log, and global user blocks.
/// The setup token is printed only to the controller-visible canister log.
import Principal "mo:core/Principal";
import Map "mo:core/Map";
import Array "mo:core/Array";
import Nat "mo:core/Nat";
import Time "mo:core/Time";
import Blob "mo:core/Blob";
import Iter "mo:core/Iter";
import Nat8 "mo:core/Nat8";
import Nat32 "mo:core/Nat32";
import Types "../common/types";
import Social "../common/social";
import Compare "../common/compare";
import Runtime "runtime";

module {
  public func isAdmin(adminIsSet : Bool, adminPrincipal : Principal, caller : Principal) : Bool {
    adminIsSet and caller == adminPrincipal
  };

  public func signedIn(caller : Principal) : Bool {
    not caller.isAnonymous()
  };

  public func logAudit(rt : Runtime.Runtime, user : Principal, action : Text, details : Text) {
    let oldLog = rt.auditLog;
    rt.auditLog := Array.tabulate(oldLog.size() + 1, func(i) = if (i < oldLog.size()) oldLog[i] else ({ timestamp = Time.now(); user; action; details }));
    if (rt.auditLog.size() > Social.MAX_AUDIT_LOG) {
      let oldLog2 = rt.auditLog;
      let excess = Nat.sub(oldLog2.size(), Social.MAX_AUDIT_LOG);
      rt.auditLog := oldLog2.values().drop(excess).take(Social.MAX_AUDIT_LOG).toArray();
    };
  };

  public func blobToHex(bytes : Blob) : Text {
    let alphabet : [Text] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];
    var hex = "";
    for (byte in bytes.values()) {
      let n = byte.toNat32().toNat();
      hex #= alphabet[n / 16];
      hex #= alphabet[n % 16];
    };
    hex
  };

  public func setBlocked(rt : Runtime.Runtime, user : Principal, block : Bool) {
    if (block) {
      rt.blockedUsers.add(Compare.principalCompare, user, ());
    } else {
      rt.blockedUsers.remove(Compare.principalCompare, user);
    };
  };

  public func isBlocked(rt : Runtime.Runtime, user : Principal) : Bool {
    switch (rt.blockedUsers.get(Compare.principalCompare, user)) {
      case (?_) { true };
      case null { false };
    }
  };
};
