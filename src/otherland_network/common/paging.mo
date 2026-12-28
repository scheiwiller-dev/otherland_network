/// Directory listing pages. Default 20 rows, clamped to 50 so a caller cannot
/// pull the whole registry in one query.
import Nat "mo:core/Nat";
import Array "mo:core/Array";
import Types "types";

module {
  public let DEFAULT_PAGE : Nat = 20;
  public let MAX_PAGE : Nat = 50;

  public func clampLimit(limit : Nat) : Nat {
    if (limit == 0) { DEFAULT_PAGE }
    else if (limit > MAX_PAGE) { MAX_PAGE }
    else { limit }
  };

  public func page<T>(items : [T], offset : Nat, limit : Nat) : Types.DirectoryPage<T> {
    let pageLimit = clampLimit(limit);
    let total = items.size();
    let start = if (offset > total) { total } else { offset };
    let remaining = Nat.sub(total, start);
    let take = Nat.min(pageLimit, remaining);
    {
      items = Array.tabulate<T>(take, func(i : Nat) : T { items[Nat.add(start, i)] });
      total;
      offset = start;
      limit = pageLimit;
      hasMore = Nat.add(start, take) < total;
    }
  };
};
