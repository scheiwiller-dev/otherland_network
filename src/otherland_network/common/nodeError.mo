/// User-facing labels for typed UserNode errors. Kept free of actor state so
/// Motoko tests can cover the mapping without deploying a canister.
import Types "types";
import Text "mo:core/Text";

module {
  public func errorLabel(error : Types.NodeError) : Text {
    switch (error) {
      case (#unauthorized) { "Unauthorized" };
      case (#notFound) { "Not found" };
      case (#limitReached) { "Limit reached" };
      case (#invalidInput) { "Invalid input" };
      case (#conflict) { "Conflict" };
      case (#internal(message)) { message };
    }
  };

  public func isPermanent(error : Types.NodeError) : Bool {
    switch (error) {
      case (#unauthorized) { true };
      case (#notFound) { true };
      case (#limitReached) { true };
      case (#invalidInput) { true };
      case (#conflict) { false };
      case (#internal(_)) { false };
    }
  };
};
