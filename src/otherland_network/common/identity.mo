/// Safe username / principal resolution for Administrator and UserNode.
/// `Principal.fromText` traps on short names such as "Bob", and Motoko
/// try/catch does not catch traps, so callers must use `principalFromTextSafe`.

import Text "mo:core/Text";
import Char "mo:core/Char";
import Nat "mo:core/Nat";
import Nat8 "mo:core/Nat8";
import Nat32 "mo:core/Nat32";
import Blob "mo:core/Blob";
import Array "mo:core/Array";
import Principal "mo:core/Principal";

module {
  let BASE32 : Text = "abcdefghijklmnopqrstuvwxyz234567";

  func crc32(bytes : [Nat8]) : Nat32 {
    var crc : Nat32 = 0xFFFFFFFF;
    for (byte in bytes.values()) {
      crc := crc ^ byte.toNat().toNat32();
      var bit : Nat = 0;
      while (bit < 8) {
        if ((crc & 1) == 1) {
          crc := (crc >> 1) ^ 0xEDB88320;
        } else {
          crc := crc >> 1;
        };
        bit += 1;
      };
    };
    crc ^ 0xFFFFFFFF
  };

  func crc32Bytes(bytes : [Nat8]) : [Nat8] {
    let value = crc32(bytes);
    [
      ((value >> 24) & 0xFF).toNat().toNat8(),
      ((value >> 16) & 0xFF).toNat().toNat8(),
      ((value >> 8) & 0xFF).toNat().toNat8(),
      (value & 0xFF).toNat().toNat8(),
    ]
  };

  func base32Value(c : Char) : ?Nat8 {
    var index : Nat = 0;
    for (candidate in BASE32.chars()) {
      if (candidate == c) {
        return ?index.toNat8();
      };
      index += 1;
    };
    null
  };

  func stripHyphens(text : Text) : Text {
    var out = "";
    for (c in text.chars()) {
      if (c != '-') {
        out #= c.toText();
      };
    };
    out
  };

  public func looksLikePrincipalText(value : Text) : Bool {
    if (Text.size(value) < 5 or Text.size(value) > 63) { return false };
    var sawHyphen = false;
    var prevHyphen = true;
    for (c in value.chars()) {
      if (c == '-') {
        if (prevHyphen) { return false };
        sawHyphen := true;
        prevHyphen := true;
      } else {
        switch (base32Value(c)) {
          case null { return false };
          case (?_) { prevHyphen := false };
        };
      };
    };
    sawHyphen and not prevHyphen
  };

  func decodeBase32(text : Text) : ?[Nat8] {
    let compact = stripHyphens(text);
    if (Text.size(compact) == 0) { return null };
    var buffer : Nat32 = 0;
    var bits : Nat = 0;
    var out : [Nat8] = [];
    for (c in compact.chars()) {
      switch (base32Value(c)) {
        case null { return null };
        case (?value) {
          buffer := (buffer << 5) | value.toNat().toNat32();
          bits += 5;
          if (bits >= 8) {
            bits -= 8;
            let shift = bits.toNat32();
            out := out.concat([((buffer >> shift) & 0xFF).toNat().toNat8()]);
            let mask : Nat32 = if (bits == 0) { 0 } else { (1 << shift) - 1 };
            buffer := buffer & mask;
          };
        };
      };
    };
    ?out
  };

  /// Parse a principal textual id. Returns null for usernames and invalid ids.
  public func principalFromTextSafe(value : Text) : ?Principal {
    if (not looksLikePrincipalText(value)) { return null };
    switch (decodeBase32(value)) {
      case null { null };
      case (?decoded) {
        if (decoded.size() < 4 or decoded.size() > 33) { return null };
        let checksum = Array.tabulate<Nat8>(4, func(i) { decoded[i] });
        let payload = Array.tabulate<Nat8>(decoded.size() - 4, func(i) { decoded[i + 4] });
        if (payload.size() > 29) { return null };
        let expected = crc32Bytes(payload);
        if (checksum[0] != expected[0] or checksum[1] != expected[1] or checksum[2] != expected[2] or checksum[3] != expected[3]) {
          return null;
        };
        let principal = Principal.fromBlob(payload.toBlob());
        if (principal.toText() != value) { return null };
        ?principal
      };
    }
  };

  public func canManageReaders(owner : ?Principal, administratorId : Principal, caller : Principal) : Bool {
    switch (owner) {
      case (?own) { caller == own or caller == administratorId };
      case null { false };
    }
  };

  public func usernameOwnedBySamePrincipal(registeredOwner : ?Principal, caller : Principal) : Bool {
    switch (registeredOwner) {
      case (?owner) { owner == caller };
      case null { false };
    }
  };
};
