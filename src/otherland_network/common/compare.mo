/// Shared Map key comparison. Every Principal map in both canisters must use
/// this function so lookups stay consistent across upgrades.
import Principal "mo:core/Principal";
import Order "mo:core/Order";

module {
  public func principalCompare(a : Principal, b : Principal) : Order.Order {
    Principal.compare(a, b)
  };
}
